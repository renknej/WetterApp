/**
 * Ensembledomäne: Mitglieder sammeln, R-7-Quantile, Tagesaggregation und
 * Regenwahrscheinlichkeit. Reine Fachberechnung ohne UI.
 *
 * Quantile folgen der linearen Interpolation nach R-7 (wie
 * `d3-array.quantile`): `h = (n - 1) * p`, `lo = floor(h)`, `hi = ceil(h)`,
 * Wert = `sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo)`.
 * Tagesgrenzen folgen der Ortszeitzone über `getDayKey` aus `time.ts`.
 */

import { getDayKey } from './time';

export interface MemberBand {
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  /** Anzahl gültiger (nicht-null, endlich) Werte. */
  n: number;
}

export type DailyAggregateMode = 'max' | 'min' | 'sum';

export interface DailyAggregate {
  days: string[];
  /** `members[tagIndex][memberIndex]`, `null` ohne gültigen Wert. */
  members: (number | null)[][];
}

export interface DailyBand {
  day: string;
  band: MemberBand | null;
}

export interface RainProbability {
  day: string;
  membersWithEvent: number;
  validMembers: number;
  probability: number | null;
}

/** Gültig sind nur endliche Zahlen; `null`, `NaN` und `Infinity` werden verworfen. */
function isValidValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sammelt alle Reihen einer Variable: exakt `<variable>` (gilt als erstes
 * Mitglied) sowie `<variable>_memberNN`, numerisch nach Mitgliednummer
 * sortiert. Keine anderen Schlüssel, `time` wird ignoriert. Die
 * Mitgliederzahl wird dynamisch ermittelt, nie hartkodiert.
 */
export function collectMemberSeries(
  hourly: Record<string, readonly (number | null)[] | undefined>,
  variable: string,
): (number | null)[][] {
  const pattern = new RegExp(`^${escapeRegExp(variable)}_member(\\d+)$`);
  const memberKeys = Object.keys(hourly)
    .map((key) => ({ key, match: pattern.exec(key) }))
    .filter((entry): entry is { key: string; match: RegExpExecArray } => entry.match !== null)
    .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));

  const series: (number | null)[][] = [];
  const base = hourly[variable];
  if (Array.isArray(base)) {
    series.push([...base]);
  }
  for (const { key } of memberKeys) {
    const values = hourly[key];
    if (Array.isArray(values)) {
      series.push([...values]);
    }
  }
  return series;
}

/** R-7-Quantil einer aufsteigend sortierten, nichtleeren Liste. */
function quantileR7(sorted: number[], p: number): number {
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.ceil(h);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (h - lo);
}

/**
 * Bildet aus Werten ein Quantilband (p10/p25/p50/p75/p90).
 * `null`, `NaN` und nicht-endliche Werte werden herausgefiltert;
 * eine leere (nach Filterung) Liste ergibt `null`.
 */
export function computeBand(values: number[]): MemberBand | null {
  const sorted = values.filter(isValidValue).sort((a, b) => a - b);
  if (sorted.length === 0) {
    return null;
  }
  return {
    p10: quantileR7(sorted, 0.1),
    p25: quantileR7(sorted, 0.25),
    p50: quantileR7(sorted, 0.5),
    p75: quantileR7(sorted, 0.75),
    p90: quantileR7(sorted, 0.9),
    n: sorted.length,
  };
}

/** Band je Zeitindex: gültige Werte aller Mitglieder zum jeweiligen Zeitpunkt. */
export function hourlyBands(
  series: (number | null)[][],
  times: number[],
): Array<{ time: number; band: MemberBand | null }> {
  return times.map((time, index) => {
    const values: number[] = [];
    for (const member of series) {
      const value = member[index];
      if (isValidValue(value)) {
        values.push(value);
      }
    }
    return { time, band: computeBand(values) };
  });
}

/**
 * Aggregiert Mitgliederreihen auf lokale Kalendertage in der Ortszeitzone.
 * `max`/`min` nehmen Maximum/Minimum der gültigen Werte, `sum` die Summe
 * (0 ist ein gültiger Wert). Ohne gültige Werte ergibt sich `null`.
 */
export function aggregateDaily(
  times: number[],
  memberSeries: (number | null)[][],
  timeZone: string,
  mode: DailyAggregateMode,
): DailyAggregate {
  const indicesByDay = new Map<string, number[]>();
  for (const [index, time] of times.entries()) {
    const day = getDayKey(time, timeZone);
    const existing = indicesByDay.get(day);
    if (existing) {
      existing.push(index);
    } else {
      indicesByDay.set(day, [index]);
    }
  }
  const days = [...indicesByDay.keys()].sort();

  const members: (number | null)[][] = days.map((day) => {
    const indices = indicesByDay.get(day) ?? [];
    return memberSeries.map((member) => {
      const values: number[] = [];
      for (const index of indices) {
        const value = member[index];
        if (isValidValue(value)) {
          values.push(value);
        }
      }
      if (values.length === 0) {
        return null;
      }
      if (mode === 'max') {
        return Math.max(...values);
      }
      if (mode === 'min') {
        return Math.min(...values);
      }
      return values.reduce((sum, value) => sum + value, 0);
    });
  });

  return { days, members };
}

/** Tagesbänder über `aggregateDaily` + `computeBand` je Tag. */
export function dailyBands(
  times: number[],
  memberSeries: (number | null)[][],
  timeZone: string,
  mode: DailyAggregateMode,
): DailyBand[] {
  const { days, members } = aggregateDaily(times, memberSeries, timeZone, mode);
  return days.map((day, index) => ({
    day,
    band: computeBand((members[index] ?? []).filter((value): value is number => value !== null)),
  }));
}

/**
 * Regenwahrscheinlichkeit je Tag aus den 24-h-Summen: Anteil der gültigen
 * Mitglieder mit Tagesumme ≥ `thresholdMm` (Standard 1,0 mm). Nenner ist
 * die Zahl gültiger Mitglieder; ohne gültige Mitglieder ist die
 * Wahrscheinlichkeit `null` (keine Division durch 0).
 */
export function rainProbability(
  times: number[],
  memberSeries: (number | null)[][],
  timeZone: string,
  thresholdMm = 1,
): RainProbability[] {
  const { days, members } = aggregateDaily(times, memberSeries, timeZone, 'sum');
  return days.map((day, index) => {
    const dayValues = members[index] ?? [];
    const validMembers = dayValues.filter((value) => value !== null).length;
    const membersWithEvent = dayValues.filter(
      (value) => value !== null && value >= thresholdMm,
    ).length;
    return {
      day,
      membersWithEvent,
      validMembers,
      probability: validMembers === 0 ? null : membersWithEvent / validMembers,
    };
  });
}

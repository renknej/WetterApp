import { quantile } from 'd3-array';
import { describe, expect, it } from 'vitest';
import {
  aggregateDaily,
  collectMemberSeries,
  computeBand,
  dailyBands,
  hourlyBands,
  rainProbability,
} from './uncertainty';

/** Epoch-Sekunden aus UTC-Komponenten. */
function utc(year: number, month: number, day: number, hour = 0): number {
  return Date.UTC(year, month - 1, day, hour) / 1000;
}

/** `count` stündliche Zeitpunkte ab `start` (Epoch-Sekunden). */
function hourlyFrom(start: number, count: number): number[] {
  return Array.from({ length: count }, (_, i) => start + i * 3600);
}

describe('collectMemberSeries', () => {
  it('sammelt Basisreihe zuerst, dann numerisch nach Mitgliednummer', () => {
    const hourly: Record<string, readonly (number | null)[]> = {
      time: [1, 2],
      temperature_2m: [4.2, 4.6],
      temperature_2m_member10: [10, 11],
      temperature_2m_member02: [3, 4],
      temperature_2m_member01: [5, 6],
      temperature_2m_max: [99, 99],
      temperature_2m_member01_extra: [88, 88],
      precipitation: [0, 0],
    };
    expect(collectMemberSeries(hourly, 'temperature_2m')).toEqual([
      [4.2, 4.6],
      [5, 6],
      [3, 4],
      [10, 11],
    ]);
  });

  it('funktioniert ohne Basisreihe und mit fehlender Variable', () => {
    expect(
      collectMemberSeries(
        { precipitation_member01: [1], precipitation_member02: [2] },
        'precipitation',
      ),
    ).toEqual([[1], [2]]);
    expect(collectMemberSeries({}, 'wind_gusts_10m')).toEqual([]);
  });

  it('ignoriert ähnliche, aber nicht passende Schlüssel', () => {
    const hourly = {
      temperature_2m_member: [1],
      temperature_2m_memberX: [2],
      temperature_2m_member01: [3],
      temperature: [4],
    };
    expect(collectMemberSeries(hourly, 'temperature_2m')).toEqual([[3]]);
  });
});

describe('computeBand', () => {
  it('liefert bekannte R-7-Quantile für [1,2,3,4,5]', () => {
    const band = computeBand([1, 2, 3, 4, 5]);
    expect(band).not.toBeNull();
    expect(band?.p10).toBeCloseTo(1.4, 10);
    expect(band?.p25).toBeCloseTo(2, 10);
    expect(band?.p50).toBeCloseTo(3, 10);
    expect(band?.p75).toBeCloseTo(4, 10);
    expect(band?.p90).toBeCloseTo(4.6, 10);
    expect(band?.n).toBe(5);
  });

  it('stimmt mit d3-array quantile überein', () => {
    const samples: number[][] = [
      [1, 2, 3, 4, 5],
      [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5],
      [10],
      [2, 2, 2],
      [-5, 0, 3.5, 12, -1],
      Array.from({ length: 51 }, (_, i) => ((i * 37) % 23) - 11),
    ];
    for (const values of samples) {
      const sorted = [...values].sort((a, b) => a - b);
      const band = computeBand(values);
      expect(band?.n).toBe(values.length);
      expect(band?.p10).toBeCloseTo(quantile(sorted, 0.1) as number, 10);
      expect(band?.p25).toBeCloseTo(quantile(sorted, 0.25) as number, 10);
      expect(band?.p50).toBeCloseTo(quantile(sorted, 0.5) as number, 10);
      expect(band?.p75).toBeCloseTo(quantile(sorted, 0.75) as number, 10);
      expect(band?.p90).toBeCloseTo(quantile(sorted, 0.9) as number, 10);
    }
  });

  it('filtert null, NaN und nicht-endliche Werte und senkt n', () => {
    const input = [1, null, 2, Number.NaN, Number.POSITIVE_INFINITY, 3] as unknown as number[];
    const band = computeBand(input);
    expect(band?.n).toBe(3);
    expect(band?.p50).toBeCloseTo(2, 10);
  });

  it('liefert null für leere Liste und für nur ungültige Werte', () => {
    expect(computeBand([])).toBeNull();
    expect(computeBand([null, Number.NaN] as unknown as number[])).toBeNull();
    expect(computeBand([Number.NEGATIVE_INFINITY])).toBeNull();
  });

  it('behandelt einen Einzelwert als alle Quantile', () => {
    expect(computeBand([7])).toEqual({ p10: 7, p25: 7, p50: 7, p75: 7, p90: 7, n: 1 });
  });

  it('ist unabhängig von der Eingabereihenfolge und verändert sie nicht', () => {
    const input = [5, 1, 3];
    expect(computeBand(input)?.p50).toBeCloseTo(3, 10);
    expect(input).toEqual([5, 1, 3]);
  });
});

describe('hourlyBands', () => {
  it('bildet je Zeitpunkt das Band über alle Mitglieder', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 15, 1), utc(2026, 1, 15, 2)];
    const series: (number | null)[][] = [
      [1, null, 3],
      [2, 2, Number.NaN as unknown as number],
    ];
    const result = hourlyBands(series, times);
    expect(result).toHaveLength(3);
    expect(result[0].time).toBe(times[0]);
    expect(result[0].band?.n).toBe(2);
    expect(result[0].band?.p50).toBeCloseTo(1.5, 10);
    expect(result[1].band?.n).toBe(1);
    expect(result[1].band?.p50).toBeCloseTo(2, 10);
    expect(result[2].band?.n).toBe(1);
    expect(result[2].band?.p50).toBeCloseTo(3, 10);
  });

  it('liefert band null, wenn zum Zeitpunkt kein gültiger Wert vorliegt', () => {
    const result = hourlyBands([[null], [Number.NaN as unknown as number]], [utc(2026, 1, 15)]);
    expect(result[0].band).toBeNull();
  });

  it('liefert bei leeren Eingaben leere Ergebnisse', () => {
    expect(hourlyBands([], [])).toEqual([]);
    expect(hourlyBands([[1, 2]], [])).toEqual([]);
  });
});

describe('aggregateDaily', () => {
  it('aggregiert max, min und sum über einen UTC-Tag', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 15, 1), utc(2026, 1, 15, 2)];
    const memberSeries: (number | null)[][] = [
      [1, 5, 3],
      [null, 2, null],
      [null, null, null],
    ];
    expect(aggregateDaily(times, memberSeries, 'UTC', 'max')).toEqual({
      days: ['2026-01-15'],
      members: [[5, 2, null]],
    });
    expect(aggregateDaily(times, memberSeries, 'UTC', 'min')).toEqual({
      days: ['2026-01-15'],
      members: [[1, 2, null]],
    });
    expect(aggregateDaily(times, memberSeries, 'UTC', 'sum')).toEqual({
      days: ['2026-01-15'],
      members: [[9, 2, null]],
    });
  });

  it('zählt 0 als gültigen Wert (Summe 0, kein null)', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 15, 1)];
    expect(aggregateDaily(times, [[0, 0]], 'UTC', 'sum')).toEqual({
      days: ['2026-01-15'],
      members: [[0]],
    });
    expect(aggregateDaily(times, [[0, null]], 'UTC', 'max').members).toEqual([[0]]);
  });

  it('bildet den 23-Stunden-Tag am Sommerzeit-Start in Europe/Berlin', () => {
    // Lokaler Tag 2026-03-29 = UTC 2026-03-28T23:00Z … 2026-03-29T22:00Z (23 h).
    const times = hourlyFrom(utc(2026, 3, 28, 23), 23);
    const memberSeries: (number | null)[][] = [
      times.map((_, i) => i),
      Array.from({ length: 23 }, () => null),
    ];
    expect(aggregateDaily(times, memberSeries, 'Europe/Berlin', 'max')).toEqual({
      days: ['2026-03-29'],
      members: [[22, null]],
    });
    expect(aggregateDaily(times, memberSeries, 'Europe/Berlin', 'min').members).toEqual([
      [0, null],
    ]);
    expect(aggregateDaily(times, memberSeries, 'Europe/Berlin', 'sum').members).toEqual([
      [253, null],
    ]);
  });

  it('bildet den 25-Stunden-Tag am Sommerzeit-Ende in Europe/Berlin', () => {
    // Lokaler Tag 2026-10-25 = UTC 2026-10-24T22:00Z … 2026-10-25T23:00Z (25 h).
    const times = hourlyFrom(utc(2026, 10, 24, 22), 25);
    const memberSeries: (number | null)[][] = [times.map((_, i) => i)];
    expect(aggregateDaily(times, memberSeries, 'Europe/Berlin', 'max')).toEqual({
      days: ['2026-10-25'],
      members: [[24]],
    });
    expect(aggregateDaily(times, memberSeries, 'Europe/Berlin', 'sum').members).toEqual([[300]]);
  });

  it('respektiert die Zeitzone statt UTC (Australia/Sydney)', () => {
    // UTC 2026-01-14T12:00Z = Sydney 23:00 (14.1.), UTC 13:00Z = Sydney 00:00 (15.1.).
    const times = [utc(2026, 1, 14, 12), utc(2026, 1, 14, 13)];
    const result = aggregateDaily(times, [[1, 2]], 'Australia/Sydney', 'sum');
    expect(result.days).toEqual(['2026-01-14', '2026-01-15']);
    expect(result.members).toEqual([[1], [2]]);
    // In UTC liegen beide Zeitpunkte auf demselben Tag.
    expect(aggregateDaily(times, [[1, 2]], 'UTC', 'sum')).toEqual({
      days: ['2026-01-14'],
      members: [[3]],
    });
  });

  it('liefert leere Ergebnisse bei leeren Zeiten und leere Zeilen ohne Mitglieder', () => {
    expect(aggregateDaily([], [[1]], 'UTC', 'max')).toEqual({ days: [], members: [] });
    expect(aggregateDaily([utc(2026, 1, 15)], [], 'UTC', 'max')).toEqual({
      days: ['2026-01-15'],
      members: [[]],
    });
  });

  it('überspringt ungültige Werte innerhalb eines Mitglieds', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 15, 1), utc(2026, 1, 15, 2)];
    const series: (number | null)[][] = [
      [Number.NaN as unknown as number, 4, Number.POSITIVE_INFINITY],
    ];
    expect(aggregateDaily(times, series, 'UTC', 'sum').members).toEqual([[4]]);
  });
});

describe('dailyBands', () => {
  it('bildet Tagesbänder über aggregateDaily + computeBand', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 15, 1), utc(2026, 1, 16)];
    // Tagesmaxima am 15.1.: 10, 12, 14; am 16.1.: nur null.
    const memberSeries: (number | null)[][] = [
      [8, 10, null],
      [9, 12, null],
      [14, 11, null],
    ];
    const result = dailyBands(times, memberSeries, 'UTC', 'max');
    expect(result).toHaveLength(2);
    expect(result[0].day).toBe('2026-01-15');
    expect(result[0].band?.n).toBe(3);
    expect(result[0].band?.p50).toBeCloseTo(12, 10);
    expect(result[1].day).toBe('2026-01-16');
    expect(result[1].band).toBeNull();
  });

  it('liefert bei leeren Eingaben ein leeres Ergebnis', () => {
    expect(dailyBands([], [], 'UTC', 'sum')).toEqual([]);
  });
});

describe('rainProbability', () => {
  it('zählt 1,0 mm exakt als Ereignis, 0,4 mm nicht, und nutzt alle gültigen Mitglieder als Nenner', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 15, 1)];
    // Mitglied 0: Summe 1,0 (zählt), Mitglied 1: Summe 0,4 (zählt nicht),
    // Mitglied 2: ein null-Stundenwert, aber gültige Tagesumme 0,2.
    const memberSeries: (number | null)[][] = [
      [0.5, 0.5],
      [0.2, 0.2],
      [null, 0.2],
    ];
    expect(rainProbability(times, memberSeries, 'UTC')).toEqual([
      { day: '2026-01-15', membersWithEvent: 1, validMembers: 3, probability: 1 / 3 },
    ]);
  });

  it('schließt Mitglieder ohne jeden gültigen Wert aus dem Nenner aus', () => {
    const times = [utc(2026, 1, 15)];
    expect(rainProbability(times, [[2], [null], [0]], 'UTC')).toEqual([
      { day: '2026-01-15', membersWithEvent: 1, validMembers: 2, probability: 1 / 2 },
    ]);
  });

  it('zählt 0 mm als gültigen Wert', () => {
    expect(rainProbability([utc(2026, 1, 15)], [[0], [0]], 'UTC')).toEqual([
      { day: '2026-01-15', membersWithEvent: 0, validMembers: 2, probability: 0 },
    ]);
  });

  it('liefert probability null bei allen null (keine Division durch 0)', () => {
    expect(rainProbability([utc(2026, 1, 15)], [[null], [null]], 'UTC')).toEqual([
      { day: '2026-01-15', membersWithEvent: 0, validMembers: 0, probability: null },
    ]);
  });

  it('respektiert einen eigenen Schwellenwert', () => {
    const times = [utc(2026, 1, 15)];
    expect(rainProbability(times, [[5], [4.9], [0]], 'UTC', 5)).toEqual([
      { day: '2026-01-15', membersWithEvent: 1, validMembers: 3, probability: 1 / 3 },
    ]);
  });

  it('liefert je Tag ein Ergebnis und leeres Ergebnis bei leeren Zeiten', () => {
    const times = [utc(2026, 1, 15), utc(2026, 1, 16)];
    expect(rainProbability(times, [[1, 0]], 'UTC')).toEqual([
      { day: '2026-01-15', membersWithEvent: 1, validMembers: 1, probability: 1 },
      { day: '2026-01-16', membersWithEvent: 0, validMembers: 1, probability: 0 },
    ]);
    expect(rainProbability([], [[1]], 'UTC')).toEqual([]);
  });
});

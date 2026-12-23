/**
 * Zeitfunktionen auf Basis von Epoch-Sekunden und IANA-Zeitzonen.
 * Alle Ortszeit-Angaben werden über `Intl.DateTimeFormat` mit
 * `formatToParts` und `hourCycle: 'h23'` ermittelt — niemals über
 * `new Date("ISO-lokal")`. Es werden keine festen Offsets hartkodiert,
 * sodass Sommerzeitwechsel korrekt abgebildet werden.
 */

export interface ZonedParts {
  year: number;
  month: number; // 1–12
  day: number; // 1–31
  hour: number; // 0–23
  minute: number; // 0–59
  second: number; // 0–59
  weekday: string; // z. B. "Dienstag"
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('de-DE', {
      timeZone,
      hourCycle: 'h23',
      weekday: 'long',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

export function getZonedParts(epochSec: number, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(new Date(epochSec * 1000));
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.get('year')),
    month: Number(values.get('month')),
    day: Number(values.get('day')),
    // Defensive: einige ICU-Versionen melden Mitternacht als 24.
    hour: Number(values.get('hour')) % 24,
    minute: Number(values.get('minute')),
    second: Number(values.get('second')),
    weekday: values.get('weekday') ?? '',
  };
}

export function getDayKey(epochSec: number, timeZone: string): string {
  const { year, month, day } = getZonedParts(epochSec, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
}

export function getHour(epochSec: number, timeZone: string): number {
  return getZonedParts(epochSec, timeZone).hour;
}

export function formatClock(epochSec: number, timeZone: string, hour12: boolean): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone,
    hour: hour12 ? 'numeric' : '2-digit',
    minute: '2-digit',
    hour12,
    ...(hour12 ? {} : { hourCycle: 'h23' }),
  }).format(new Date(epochSec * 1000));
}

export function formatDate(epochSec: number, timeZone: string): string {
  const { year, month, day } = getZonedParts(epochSec, timeZone);
  return `${pad(day)}.${pad(month)}.${year}`;
}

export function formatDateTime(epochSec: number, timeZone: string, hour12: boolean): string {
  return `${formatDate(epochSec, timeZone)}, ${formatClock(epochSec, timeZone, hour12)}`;
}

/** Kalender-„Morgen“ eines Tages-Schlüssels (reine Datumsarithmetik, keine Zeitzone). */
function nextDayKey(dayKey: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

function capitalize(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

export function formatDayLabel(epochSec: number, timeZone: string, nowSec: number): string {
  const dayKey = getDayKey(epochSec, timeZone);
  const todayKey = getDayKey(nowSec, timeZone);
  if (dayKey === todayKey) return 'Heute';
  if (dayKey === nextDayKey(todayKey)) return 'Morgen';
  return capitalize(getZonedParts(epochSec, timeZone).weekday);
}

/**
 * Gruppiert Zeitpunkte (Epoch-Sekunden) nach lokalem Kalendertag.
 * Gibt eine Map von Tages-Schlüssel ("YYYY-MM-DD") auf die Zeitpunkte
 * in der Eingabereihenfolge zurück.
 */
export function groupByLocalDay(times: number[], timeZone: string): Map<string, number[]> {
  const groups = new Map<string, number[]>();
  for (const time of times) {
    const key = getDayKey(time, timeZone);
    const existing = groups.get(key);
    if (existing) {
      existing.push(time);
    } else {
      groups.set(key, [time]);
    }
  }
  return groups;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours} Std. ${minutes} Min.` : `${hours} Std.`;
  }
  if (minutes > 0) {
    return secs > 0 ? `${minutes} Min. ${secs} Sek.` : `${minutes} Min.`;
  }
  return `${secs} Sek.`;
}

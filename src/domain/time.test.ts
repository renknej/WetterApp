import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDate,
  formatDateTime,
  formatDayLabel,
  formatDuration,
  getDayKey,
  getHour,
  getZonedParts,
  groupByLocalDay,
} from './time';

/** Epoch-Sekunden aus UTC-Komponenten (unabhängig von der lokalen Zone des Tests). */
const utc = (...args: Parameters<typeof Date.UTC>) => Date.UTC(...args) / 1000;

describe('getZonedParts / getDayKey / getHour', () => {
  it('löst denselben Zeitpunkt zonenabhängig auf', () => {
    const instant = utc(2026, 11, 22, 13, 5, 9);

    expect(getZonedParts(instant, 'Europe/Berlin')).toMatchObject({
      year: 2026,
      month: 12,
      day: 22,
      hour: 14,
      minute: 5,
      second: 9,
      weekday: 'Dienstag',
    });
    expect(getZonedParts(instant, 'UTC').hour).toBe(13);
    expect(getZonedParts(instant, 'America/New_York')).toMatchObject({ day: 22, hour: 8 });
    // Sydney ist im Dezember auf Sommerzeit (UTC+11): bereits der Folgetag.
    expect(getZonedParts(instant, 'Australia/Sydney')).toMatchObject({ day: 23, hour: 0 });
  });

  it('bildet Tages-Schlüssel je Zeitzone', () => {
    const instant = utc(2026, 11, 22, 13, 5, 9);
    expect(getDayKey(instant, 'Europe/Berlin')).toBe('2026-12-22');
    expect(getDayKey(instant, 'UTC')).toBe('2026-12-22');
    expect(getDayKey(instant, 'America/New_York')).toBe('2026-12-22');
    expect(getDayKey(instant, 'Australia/Sydney')).toBe('2026-12-23');
  });

  it('kennt den Sommerzeit-Sprung nach vorn in Berlin (23 Std. Tag)', () => {
    // 2026-03-29, 01:00 UTC: Berlin springt von 02:00 auf 03:00.
    expect(getHour(utc(2026, 2, 29, 0, 30), 'Europe/Berlin')).toBe(1);
    expect(getHour(utc(2026, 2, 29, 1, 30), 'Europe/Berlin')).toBe(3);
    expect(getDayKey(utc(2026, 2, 29, 1, 30), 'Europe/Berlin')).toBe('2026-03-29');
  });

  it('kennt den Sommerzeit-Rücksprung in Berlin (25 Std. Tag)', () => {
    // 2026-10-25: die Stunde 02:00 kommt doppelt vor.
    expect(getZonedParts(utc(2026, 9, 25, 0, 30), 'Europe/Berlin')).toMatchObject({
      hour: 2,
      minute: 30,
    });
    expect(getZonedParts(utc(2026, 9, 25, 1, 30), 'Europe/Berlin')).toMatchObject({
      hour: 2,
      minute: 30,
    });
  });

  it('kennt den Sommerzeitwechsel in Sydney (südliche Hemisphäre)', () => {
    // 2026-10-04: Sydney springt von 02:00 auf 03:00 (AEST → AEDT).
    expect(getHour(utc(2026, 9, 3, 15, 30), 'Australia/Sydney')).toBe(1);
    expect(getHour(utc(2026, 9, 3, 16, 30), 'Australia/Sydney')).toBe(3);
  });
});

describe('Formatierung', () => {
  it('formatiert Uhrzeit 24 h und 12 h', () => {
    const instant = utc(2026, 11, 22, 13, 5);
    expect(formatClock(instant, 'Europe/Berlin', false)).toBe('14:05');
    expect(formatClock(instant, 'Europe/Berlin', true)).toBe('2:05 PM');
    expect(formatClock(instant, 'America/New_York', false)).toBe('08:05');
    expect(formatClock(instant, 'America/New_York', true)).toBe('8:05 AM');
  });

  it('formatiert Mitternacht zonenabhängig', () => {
    // 23:00 UTC = 00:00 in Berlin (Folgetag).
    expect(formatClock(utc(2026, 11, 22, 23, 0), 'Europe/Berlin', false)).toBe('00:00');
    expect(formatClock(utc(2026, 11, 22, 23, 0), 'UTC', false)).toBe('23:00');
  });

  it('formatiert Datum und Datum+Uhrzeit', () => {
    const instant = utc(2026, 11, 22, 13, 5);
    expect(formatDate(instant, 'Europe/Berlin')).toBe('22.12.2026');
    expect(formatDate(instant, 'Australia/Sydney')).toBe('23.12.2026');
    expect(formatDateTime(instant, 'Europe/Berlin', false)).toBe('22.12.2026, 14:05');
    expect(formatDateTime(instant, 'Europe/Berlin', true)).toBe('22.12.2026, 2:05 PM');
  });
});

describe('formatDayLabel', () => {
  it('erkennt Heute, Morgen und Wochentag in der Zielzeitzone', () => {
    const now = utc(2026, 11, 22, 11, 0); // 12:00 in Berlin
    expect(formatDayLabel(utc(2026, 11, 22, 20, 0), 'Europe/Berlin', now)).toBe('Heute');
    expect(formatDayLabel(utc(2026, 11, 23, 9, 0), 'Europe/Berlin', now)).toBe('Morgen');
    expect(formatDayLabel(utc(2026, 11, 24, 9, 0), 'Europe/Berlin', now)).toBe('Donnerstag');
  });

  it('erkennt Morgen auch über den Sommerzeit-Sprung hinweg', () => {
    const now = utc(2026, 2, 28, 11, 0); // 12:00 CET am 28.03.
    // 12:00 CEST am 29.03. (nur 23 Std. später, aber nächster Kalendertag).
    expect(formatDayLabel(utc(2026, 2, 29, 10, 0), 'Europe/Berlin', now)).toBe('Morgen');
  });

  it('nutzt die Zielzeitzone, nicht die lokale Zone', () => {
    const now = utc(2026, 11, 22, 12, 0); // 23:00 in Sydney am 22.12.
    expect(formatDayLabel(utc(2026, 11, 22, 11, 0), 'Australia/Sydney', now)).toBe('Heute');
    // 20:00 UTC = 07:00 am 23.12. in Sydney.
    expect(formatDayLabel(utc(2026, 11, 22, 20, 0), 'Australia/Sydney', now)).toBe('Morgen');
  });
});

describe('groupByLocalDay', () => {
  it('gruppiert nach lokalem Kalendertag', () => {
    const times = [utc(2026, 11, 22, 22, 0), utc(2026, 11, 22, 23, 0), utc(2026, 11, 23, 1, 0)];
    const berlin = groupByLocalDay(times, 'Europe/Berlin');
    expect([...berlin.keys()]).toEqual(['2026-12-22', '2026-12-23']);
    expect(berlin.get('2026-12-22')).toEqual([times[0]]);
    expect(berlin.get('2026-12-23')).toEqual([times[1], times[2]]);

    // In UTC fallen alle drei Zeitpunkte auf zwei Tage, aber anders geschnitten:
    // 22:00 und 23:00 UTC am 22.12., 01:00 UTC am 23.12.
    const utcGroups = groupByLocalDay(times, 'UTC');
    expect(utcGroups.get('2026-12-22')).toEqual([times[0], times[1]]);
    expect(utcGroups.get('2026-12-23')).toEqual([times[2]]);
  });

  it('liefert für eine leere Eingabe eine leere Map', () => {
    expect(groupByLocalDay([], 'Europe/Berlin').size).toBe(0);
  });
});

describe('formatDuration', () => {
  it('formatiert Stunden, Minuten und Sekunden deutsch', () => {
    expect(formatDuration(9 * 3600 + 12 * 60)).toBe('9 Std. 12 Min.');
    expect(formatDuration(3600)).toBe('1 Std.');
    expect(formatDuration(60)).toBe('1 Min.');
    expect(formatDuration(3601)).toBe('1 Std.');
    expect(formatDuration(3661)).toBe('1 Std. 1 Min.');
    expect(formatDuration(90)).toBe('1 Min. 30 Sek.');
    expect(formatDuration(45)).toBe('45 Sek.');
    expect(formatDuration(0)).toBe('0 Sek.');
  });

  it('klemmt negative Eingaben auf null', () => {
    expect(formatDuration(-10)).toBe('0 Sek.');
  });
});

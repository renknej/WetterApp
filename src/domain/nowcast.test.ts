import { describe, expect, it } from 'vitest';
import { NOWCAST_THRESHOLD_MM, describeNowcast } from './nowcast';
import type { NowcastPoint } from './nowcast';

const T0 = 1_700_000_000;
const MIN = 60;

function points(values: (number | null)[]): NowcastPoint[] {
  return values.map((precipitation, i) => ({ time: T0 + i * 15 * MIN, precipitation }));
}

describe('describeNowcast', () => {
  it('hat die Standard-Schwelle 0.1 mm', () => {
    expect(NOWCAST_THRESHOLD_MM).toBe(0.1);
  });

  it('meldet bei leerer Liste trocken', () => {
    expect(describeNowcast([])).toEqual({ kind: 'dry' });
  });

  it('meldet bei durchgehend unter Schwelle trocken', () => {
    expect(describeNowcast(points([0, 0.05, null, 0.09]))).toEqual({ kind: 'dry' });
  });

  it('meldet trocken → Regen als starts mit Startzeit', () => {
    expect(describeNowcast(points([0, 0, 0.2, 0.3]))).toEqual({
      kind: 'starts',
      startsInMinutes: 30,
    });
  });

  it('ergänzt stopsInMinutes, wenn nach dem Start wieder trocken wird', () => {
    expect(describeNowcast(points([0, 0.2, 0, 0]))).toEqual({
      kind: 'starts',
      startsInMinutes: 15,
      stopsInMinutes: 30,
    });
  });

  it('meldet Regen → trocken als stops mit Endzeit', () => {
    expect(describeNowcast(points([0.2, 0.3, 0, 0]))).toEqual({
      kind: 'stops',
      stopsInMinutes: 30,
    });
  });

  it('meldet durchgehenden Niederschlag als ongoing', () => {
    expect(describeNowcast(points([0.1, 0.2, 0.5]))).toEqual({ kind: 'ongoing' });
  });

  it('zählt exakt 0.1 als Niederschlag', () => {
    expect(describeNowcast(points([0, 0.1]))).toEqual({
      kind: 'starts',
      startsInMinutes: 15,
    });
    expect(describeNowcast(points([0.1, 0.1]))).toEqual({ kind: 'ongoing' });
  });

  it('zählt null als unter der Schwelle', () => {
    expect(describeNowcast(points([0.2, null, 0.2]))).toEqual({
      kind: 'stops',
      stopsInMinutes: 15,
    });
    expect(describeNowcast(points([null, null]))).toEqual({ kind: 'dry' });
  });

  it('rundet die Minuten aus der Zeitdifferenz', () => {
    expect(
      describeNowcast([
        { time: T0, precipitation: 0 },
        { time: T0 + 16 * MIN, precipitation: 1 },
      ]),
    ).toEqual({ kind: 'starts', startsInMinutes: 16 });
  });

  it('respektiert eine angegebene Schwelle', () => {
    expect(describeNowcast(points([0.05, 0.3]), 0.5)).toEqual({ kind: 'dry' });
    expect(describeNowcast(points([0.05, 0.3]), 0.2)).toEqual({
      kind: 'starts',
      startsInMinutes: 15,
    });
  });
});

import { describe, expect, it } from 'vitest';
import type { WmsLayerMeta } from './capabilities';
import { computeTimeline, findNearestIndex, nearestFrameIndex, snapToStep } from './timeline';

const BASE = Date.parse('2026-12-21T00:00:00Z') / 1000;

function meta(name: string, times: number[]): WmsLayerMeta {
  return { name, title: name, styles: [], times };
}

function steps(count: number, stepSec: number): number[] {
  return Array.from({ length: count }, (_, i) => BASE + i * stepSec);
}

describe('snapToStep', () => {
  it('rundet auf das Raster und lässt Schritt ≤ 0 unverändert', () => {
    expect(snapToStep(BASE + 900, 60)).toBe(BASE);
    expect(snapToStep(BASE + 2700, 60)).toBe(BASE + 3600);
    expect(snapToStep(BASE + 900, 0)).toBe(BASE + 900);
  });
});

describe('nearestFrameIndex', () => {
  const times = [BASE, BASE + 3600, BASE + 7200];

  it('findet exakt, davor und danach', () => {
    expect(nearestFrameIndex(times, (BASE + 3600) * 1000)).toBe(1);
    expect(nearestFrameIndex(times, (BASE + 1000) * 1000)).toBe(0);
    expect(nearestFrameIndex(times, (BASE + 8000) * 1000)).toBe(2);
  });

  it('bei Gleichstand gewinnt der frühere Eintrag', () => {
    expect(nearestFrameIndex(times, (BASE + 1800) * 1000)).toBe(0);
    expect(nearestFrameIndex(times, (BASE + 5400) * 1000)).toBe(1);
  });

  it('leere Liste → -1; findNearestIndex ist dasselbe Verhalten', () => {
    expect(nearestFrameIndex([], BASE * 1000)).toBe(-1);
    expect(findNearestIndex(times, (BASE + 3600) * 1000)).toBe(1);
  });
});

describe('computeTimeline', () => {
  it('bildet die Schnittmenge zweier Layer (nicht gemeinsame Zeiten fallen weg)', () => {
    const hourly = meta('a', steps(7, 3600));
    const every2h = meta('b', steps(4, 7200));
    expect(computeTimeline([[hourly], [every2h]], 60, BASE * 1000)).toEqual([
      BASE,
      BASE + 7200,
      BASE + 14400,
      BASE + 21600,
    ]);
  });

  it('snappt stündliche Zeiten auf das 3-h-Raster', () => {
    const a = meta('a', steps(25, 3600));
    const b = meta('b', steps(25, 3600));
    const result = computeTimeline([[a], [b]], 180, BASE * 1000);
    expect(result).toHaveLength(9);
    expect(result[0]).toBe(BASE);
    expect(result[result.length - 1]).toBe(BASE + 24 * 3600);
    expect(result).toEqual(steps(9, 10800));
  });

  it('leere Schnittmenge, leere Eingabe und Listen ohne Zeiten → []', () => {
    expect(
      computeTimeline([[meta('a', [BASE])], [meta('b', [BASE + 7200])]], 60, BASE * 1000),
    ).toEqual([]);
    expect(computeTimeline([], 60, BASE * 1000)).toEqual([]);
    expect(computeTimeline([[meta('a', [])]], 60, BASE * 1000)).toEqual([]);
    expect(
      computeTimeline([[meta('a', [])], [meta('b', steps(3, 3600))]], 60, BASE * 1000),
    ).toEqual(steps(3, 3600));
  });

  it('Radar-Fenster: 40 5-min-Schritte, now am Ende → letzte 24', () => {
    const times = steps(40, 300);
    const result = computeTimeline([[meta('radar', times)]], 5, times[times.length - 1] * 1000);
    expect(result).toHaveLength(24);
    expect(result[0]).toBe(times[16]);
    expect(result[result.length - 1]).toBe(times[39]);
  });

  it('Vorhersage: 40 3-h-Schritte, now in der Mitte → start = idx - 1, max. 24', () => {
    const times = steps(40, 10800);
    const nowMs = times[15] * 1000;
    const result = computeTimeline([[meta('lage', times)]], 180, nowMs);
    expect(result).toHaveLength(24);
    expect(result[0]).toBe(times[14]);
    expect(result[result.length - 1]).toBe(times[37]);
  });

  it('maxFrames < 1 → []', () => {
    expect(computeTimeline([[meta('a', steps(3, 3600))]], 60, BASE * 1000, 0)).toEqual([]);
    expect(computeTimeline([[meta('a', steps(3, 3600))]], 60, BASE * 1000, -1)).toEqual([]);
  });
});

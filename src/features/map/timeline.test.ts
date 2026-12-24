import { describe, expect, it } from 'vitest';
import { findNearestIndex, nearestFrameIndex, snapToStep } from './timeline';

const BASE = Date.parse('2026-12-21T00:00:00Z') / 1000;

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

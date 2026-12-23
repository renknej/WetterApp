import { describe, expect, it } from 'vitest';
import { getMoonPhase } from './astro';

const REFERENCE_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const SYNODIC_DAYS = 29.530588853;
const MS_PER_DAY = 86_400_000;

describe('getMoonPhase', () => {
  it('erkennt die Referenz-Neumondzeit', () => {
    const result = getMoonPhase(REFERENCE_NEW_MOON_MS);
    expect(result.phase).toBeCloseTo(0, 10);
    expect(result.name).toBe('Neumond');
    expect(result.illumination).toBeCloseTo(0, 10);
  });

  it('erkennt den Vollmond nach ca. 14,77 Tagen', () => {
    const result = getMoonPhase(REFERENCE_NEW_MOON_MS + (SYNODIC_DAYS / 2) * MS_PER_DAY);
    expect(result.phase).toBeCloseTo(0.5, 6);
    expect(result.name).toBe('Vollmond');
    expect(result.illumination).toBeCloseTo(1, 6);
  });

  it('erkennt das Erste Viertel nach ca. 7,38 Tagen', () => {
    const result = getMoonPhase(REFERENCE_NEW_MOON_MS + (SYNODIC_DAYS / 4) * MS_PER_DAY);
    expect(result.phase).toBeCloseTo(0.25, 6);
    expect(result.name).toBe('Erstes Viertel');
    expect(result.illumination).toBeCloseTo(0.5, 6);
  });

  it('liefert Werte in den gültigen Bereichen', () => {
    for (const offsetDays of [-40, -1, 0, 3.7, 14.77, 29.53, 100, 365.25, 10_000]) {
      const result = getMoonPhase(REFERENCE_NEW_MOON_MS + offsetDays * MS_PER_DAY);
      expect(result.phase).toBeGreaterThanOrEqual(0);
      expect(result.phase).toBeLessThan(1);
      expect(result.illumination).toBeGreaterThanOrEqual(0);
      expect(result.illumination).toBeLessThanOrEqual(1);
    }
  });

  it('weist alle acht Phasenabschnitte zu', () => {
    const names = Array.from(
      { length: 8 },
      (_, i) =>
        getMoonPhase(REFERENCE_NEW_MOON_MS + ((i + 0.5) / 8) * SYNODIC_DAYS * MS_PER_DAY).name,
    );
    expect(names).toEqual([
      'Neumond',
      'zunehmende Sichel',
      'Erstes Viertel',
      'zunehmender Mond',
      'Vollmond',
      'abnehmender Mond',
      'Letztes Viertel',
      'abnehmende Sichel',
    ]);
  });
});

/**
 * Mondphasen-Helfer.
 *
 * Die Phase wird aus einer bekannten Referenz (Neumond am
 * 2000-01-06T18:14:00Z) und der synodischen Periode berechnet.
 */

const REFERENCE_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const SYNODIC_PERIOD_DAYS = 29.530588853;
const MS_PER_DAY = 86_400_000;

const PHASE_NAMES = [
  'Neumond',
  'zunehmende Sichel',
  'Erstes Viertel',
  'zunehmender Mond',
  'Vollmond',
  'abnehmender Mond',
  'Letztes Viertel',
  'abnehmende Sichel',
] as const;

export interface MoonPhase {
  /** Mondphase im Bereich 0..1 (0 = Neumond, 0.5 = Vollmond). */
  phase: number;
  name: string;
  /** Beleuchtungsanteil im Bereich 0..1. */
  illumination: number;
}

/** Berechnet Mondphase, Name und Beleuchtung für einen Zeitpunkt (Epoch-ms). */
export function getMoonPhase(epochMs: number): MoonPhase {
  const elapsedDays = (epochMs - REFERENCE_NEW_MOON_MS) / MS_PER_DAY;
  const phase = (((elapsedDays / SYNODIC_PERIOD_DAYS) % 1) + 1) % 1;
  const illumination = (1 - Math.cos(2 * Math.PI * phase)) / 2;
  // Kleine Toleranz gegen Float-Rundung an exakten Abschnittsgrenzen (z. B. phase == 0.5).
  const index = Math.min(PHASE_NAMES.length - 1, Math.floor(phase * PHASE_NAMES.length + 1e-9));
  return { phase, name: PHASE_NAMES[index], illumination };
}

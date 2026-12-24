/**
 * Zeitleisten-Helfer für Karten-Frames (Epoch-Sekunden).
 */

/** Rundet `timeSec` auf das Raster von `stepMinutes` Minuten; bei Schritt ≤ 0 unverändert. */
export function snapToStep(timeSec: number, stepMinutes: number): number {
  if (!(stepMinutes > 0)) return timeSec;
  const stepSec = stepMinutes * 60;
  return Math.round(timeSec / stepSec) * stepSec;
}

/** Index des Werts in `times` mit der kleinsten Differenz zu `nowMs`; Gleichstand → früherer Eintrag; leere Liste → -1. */
export function nearestFrameIndex(times: number[], nowMs: number): number {
  if (times.length === 0) return -1;
  const target = nowMs / 1000;
  let bestIndex = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < times.length; i++) {
    const diff = Math.abs(times[i] - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIndex = i;
    }
  }
  return bestIndex;
}

/** Alias für die UI („Jetzt“-Button): nächstliegender Frame zu `nowMs`. */
export function findNearestIndex(times: number[], nowMs: number): number {
  return nearestFrameIndex(times, nowMs);
}

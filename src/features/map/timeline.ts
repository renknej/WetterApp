/**
 * Zeitleisten-Berechnung für WMS-Layer: Zeiten auf das gewählte Raster
 * snappen, Schnittmenge über alle beteiligten Layer bilden und bei mehr
 * als `maxFrames` ein Fenster um „jetzt" bilden.
 */

import type { WmsLayerMeta } from './capabilities';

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

/** Alias für die UI („Jetzt"-Button): nächstliegender Frame zu `nowMs`. */
export function findNearestIndex(times: number[], nowMs: number): number {
  return nearestFrameIndex(times, nowMs);
}

/**
 * Berechnet die gemeinsamen, gesnappten Zeitschritte aller beteiligten Layer.
 *
 * - Metas mit leeren `times` werden ignoriert; Listen ohne nutzbare Zeiten
 *   nehmen nicht an der Schnittmenge teil. Ganz ohne Zeiten → `[]`.
 * - `maxFrames < 1` → `[]`. Bei mehr Treffern als `maxFrames`: Fenster um
 *   „jetzt" (`nearestFrameIndex`, ein Schritt davor bis maximal `maxFrames`).
 */
export function computeTimeline(
  metasPerLayer: WmsLayerMeta[][],
  stepMinutes: number,
  nowMs: number,
  maxFrames = 24,
): number[] {
  if (maxFrames < 1) return [];

  const perLayerSets: Set<number>[] = [];
  for (const metas of metasPerLayer) {
    const snapped = new Set<number>();
    for (const meta of metas) {
      if (!meta.times || meta.times.length === 0) continue;
      for (const timeSec of meta.times) {
        snapped.add(snapToStep(timeSec, stepMinutes));
      }
    }
    if (snapped.size > 0) perLayerSets.push(snapped);
  }
  if (perLayerSets.length === 0) return [];

  const intersection = [...perLayerSets[0]]
    .filter((timeSec) => perLayerSets.every((set) => set.has(timeSec)))
    .sort((a, b) => a - b);

  if (intersection.length <= maxFrames) return intersection;

  const idx = nearestFrameIndex(intersection, nowMs);
  const start = Math.min(Math.max(0, idx - 1), intersection.length - maxFrames);
  return intersection.slice(start, start + maxFrames);
}

/**
 * RainViewer-Radar-Metadaten-Client.
 *
 * Lädt `weather-maps.json` (Host + Frame-Liste) und normalisiert die vom
 * Server gelieferten Frames (Vergangenheit + Nowcast). Die Metadaten werden
 * 5 Minuten im Speicher gecacht; es werden ausschließlich gelieferte Frames
 * verwendet (keine selbst erzeugten).
 */

import { buildRainViewerMapsUrl } from './endpoints';
import { fetchJson } from './http';
import { rainViewerMapsSchema, type RainViewerMapsResponse } from './schemas';

export interface RadarFrame {
  /** Epoch-Sekunden. */
  time: number;
  path: string;
}

export interface RadarMapsData {
  host: string;
  /** Vergangene und Nowcast-Frames, chronologisch sortiert. */
  frames: RadarFrame[];
}

const CACHE_TTL_MS = 5 * 60_000; // 5 Minuten

interface CacheEntry {
  fetchedAt: number;
  data: RadarMapsData;
}

let cache: CacheEntry | null = null;

function toFrames(frames: RainViewerMapsResponse['radar']['past']): RadarFrame[] {
  const result: RadarFrame[] = [];
  for (const frame of frames) {
    if (
      Number.isFinite(frame.time) &&
      typeof frame.path === 'string' &&
      frame.path.trim() !== ''
    ) {
      result.push({ time: frame.time, path: frame.path });
    }
  }
  return result;
}

export async function fetchRadarMaps(signal?: AbortSignal): Promise<RadarMapsData> {
  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return cache.data;
  }
  const response = await fetchJson<RainViewerMapsResponse>(
    buildRainViewerMapsUrl(),
    rainViewerMapsSchema,
    { signal, timeoutMs: 15_000 },
  );
  const frames = [...toFrames(response.radar.past), ...toFrames(response.radar.nowcast)].sort(
    (a, b) => a.time - b.time,
  );
  const data: RadarMapsData = { host: response.host, frames };
  cache = { fetchedAt: Date.now(), data };
  return data;
}

/** Setzt den In-Memory-Cache zurück (für Tests). */
export function clearRadarMapsCache(): void {
  cache = null;
}

/**
 * Hook für WMS-GetCapabilities eines Karten-Layers: 30-min-TTL-Cache in
 * localStorage, Abruf über TanStack Query (staleTime 30 min, gcTime 24 h,
 * retry 1), 20-s-Timeout beim Fetch. Liefert nur die Metas der in
 * `layer.wmsLayers` aufgeführten Layer, in Katalogreihenfolge.
 */

import { useQuery } from '@tanstack/react-query';
import { HttpError, NetworkError, TimeoutError } from '../../api/http';
import { parseWmsCapabilities, type WmsLayerMeta } from './capabilities';
import type { MapLayer } from './layers';
import { buildWmsCapabilitiesUrl } from './wms';

const CACHE_TTL_MS = 1_800_000; // 30 Minuten
const GC_TIME_MS = 24 * 60 * 60 * 1000; // 24 Stunden
const FETCH_TIMEOUT_MS = 45_000; // 45 Sekunden (DWD-Capabilities sind ~2 MB und teils langsam)
const CACHE_PREFIX = 'wetter.wmscaps.v1:';

interface CachedCapabilities {
  fetchedAt: number;
  metas: WmsLayerMeta[];
}

function cacheKey(layerId: string): string {
  return `${CACHE_PREFIX}${layerId}`;
}

function isValidCachedMeta(value: unknown): value is WmsLayerMeta {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as { name?: unknown; times?: unknown };
  return typeof candidate.name === 'string' && Array.isArray(candidate.times);
}

/** Frischer (TTL < 30 min) und wohlgeformter Cache-Eintrag, sonst `null`. */
function readCache(layerId: string): WmsLayerMeta[] | null {
  try {
    const raw = localStorage.getItem(cacheKey(layerId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const candidate = parsed as Partial<CachedCapabilities>;
    if (typeof candidate.fetchedAt !== 'number' || !Number.isFinite(candidate.fetchedAt)) {
      return null;
    }
    if (Date.now() - candidate.fetchedAt >= CACHE_TTL_MS) return null;
    if (!Array.isArray(candidate.metas) || !candidate.metas.every(isValidCachedMeta)) {
      return null;
    }
    return candidate.metas;
  } catch {
    return null;
  }
}

/** Cache-Schreiben ist best-effort: Quota-/Privacy-Fehler werden ignoriert. */
function writeCache(layerId: string, metas: WmsLayerMeta[]): void {
  try {
    const entry: CachedCapabilities = { fetchedAt: Date.now(), metas };
    localStorage.setItem(cacheKey(layerId), JSON.stringify(entry));
  } catch {
    // Quota/Privacy: App bleibt funktionsfähig, nächster Abruf holt frische Daten.
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

async function fetchLayerCapabilities(
  layer: MapLayer,
  externalSignal?: AbortSignal,
): Promise<WmsLayerMeta[]> {
  const cached = readCache(layer.id);
  if (cached) return cached;

  const url = buildWmsCapabilitiesUrl();
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, FETCH_TIMEOUT_MS);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch (error) {
      if (externalSignal?.aborted) {
        throw externalSignal.reason ?? error;
      }
      if (timedOut) {
        throw new TimeoutError(url, FETCH_TIMEOUT_MS);
      }
      if (isAbortError(error)) throw error;
      throw new NetworkError(`Netzwerkfehler für ${url}`, { url, cause: error });
    }

    if (!response.ok) {
      throw new HttpError(response.status, url);
    }

    const xml = await response.text();
    const all = parseWmsCapabilities(xml);
    const metas: WmsLayerMeta[] = [];
    for (const entry of layer.wmsLayers) {
      // Der DWD liefert Layer-Namen je nach Endpoint mit oder ohne
      // `dwd:`-Präfix (z. B. `Icon-eu_…` vs. `dwd:Icon-eu_…`); beides
      // akzeptieren, damit die Zeitleiste auch live gefüllt wird.
      const unprefixed = entry.layer.replace(/^dwd:/, '');
      const meta =
        all.get(entry.layer) ??
        all.get(unprefixed) ??
        all.get(`dwd:${unprefixed}`);
      if (meta) metas.push({ ...meta, name: entry.layer });
    }
    writeCache(layer.id, metas);
    return metas;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export function useLayerCapabilities(layer: MapLayer) {
  const query = useQuery<WmsLayerMeta[]>({
    queryKey: ['wms-caps', layer.id],
    staleTime: CACHE_TTL_MS,
    gcTime: GC_TIME_MS,
    retry: 1,
    queryFn: ({ signal }) => fetchLayerCapabilities(layer, signal),
  });

  return {
    metas: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    refetch: (): void => {
      void query.refetch();
    },
    isFetching: query.isFetching,
  };
}

import { openDB, type IDBPDatabase } from 'idb';

export const CACHE_DB_NAME = 'wetter-cache';
export const CACHE_DB_VERSION = 1;
export const CACHE_STORE_NAME = 'entries';
export const CACHE_SCHEMA_VERSION = 1;
export const MAX_CACHED_PLACES = 8;

export type CacheKind = 'forecast' | 'ensemble' | 'air' | 'pollen' | 'alerts';

export interface CacheEnvelope<T = unknown> {
  schemaVersion: number;
  /** Abrufzeitpunkt in Millisekunden (Epoch). */
  fetchedAt: number;
  timezone?: string;
  data: T;
}

export function cacheKey(placeId: string, kind: CacheKind): string {
  return `${placeId}::${kind}`;
}

async function openCacheDb(): Promise<IDBPDatabase> {
  return openDB<unknown>(CACHE_DB_NAME, CACHE_DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
        db.createObjectStore(CACHE_STORE_NAME, { keyPath: 'key' });
      }
    },
  });
}

function placeIdOfKey(key: string): string {
  const idx = key.lastIndexOf('::');
  return idx === -1 ? key : key.slice(0, idx);
}

/** Entfernt Einträge der ältesten Orte, sodass höchstens 8 Orte bleiben. */
async function pruneOldPlaces(db: IDBPDatabase): Promise<void> {
  const entries = (await db.getAll(CACHE_STORE_NAME)) as Array<
    CacheEnvelope<unknown> & { key: string }
  >;
  const newestByPlace = new Map<string, number>();
  for (const entry of entries) {
    if (typeof entry?.key !== 'string') continue;
    const placeId = placeIdOfKey(entry.key);
    const fetchedAt = typeof entry.fetchedAt === 'number' ? entry.fetchedAt : 0;
    newestByPlace.set(placeId, Math.max(newestByPlace.get(placeId) ?? -Infinity, fetchedAt));
  }
  if (newestByPlace.size <= MAX_CACHED_PLACES) return;
  const oldestFirst = [...newestByPlace.entries()].sort((a, b) => a[1] - b[1]);
  const excess = new Set(
    oldestFirst.slice(0, newestByPlace.size - MAX_CACHED_PLACES).map(([id]) => id),
  );
  for (const entry of entries) {
    if (excess.has(placeIdOfKey(entry.key))) {
      await db.delete(CACHE_STORE_NAME, entry.key);
    }
  }
}

/**
 * Liest einen Cache-Eintrag. Liefert `null`, wenn kein Eintrag existiert,
 * die Schema-Version abweicht (Eintrag wird dann gelöscht) oder ein Fehler
 * auftritt.
 */
export async function readCache<T>(
  placeId: string,
  kind: CacheKind,
): Promise<CacheEnvelope<T> | null> {
  try {
    const db = await openCacheDb();
    try {
      const entry = (await db.get(CACHE_STORE_NAME, cacheKey(placeId, kind))) as
        (CacheEnvelope<T> & { key: string }) | undefined;
      if (!entry) return null;
      if (entry.schemaVersion !== CACHE_SCHEMA_VERSION) {
        await db.delete(CACHE_STORE_NAME, cacheKey(placeId, kind));
        return null;
      }
      return entry;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

/**
 * Schreibt einen Eintrag und räumt danach alte Orte auf. Gibt `false`
 * zurück, wenn das Schreiben fehlschlägt (z. B. QuotaExceededError) —
 * wirft niemals.
 */
export async function writeCache<T>(
  placeId: string,
  kind: CacheKind,
  data: T,
  meta?: { timezone?: string },
): Promise<boolean> {
  try {
    const db = await openCacheDb();
    try {
      const envelope: CacheEnvelope<T> & { key: string } = {
        key: cacheKey(placeId, kind),
        schemaVersion: CACHE_SCHEMA_VERSION,
        fetchedAt: Date.now(),
        ...(meta?.timezone !== undefined ? { timezone: meta.timezone } : {}),
        data,
      };
      await db.put(CACHE_STORE_NAME, envelope);
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
  // Aufräumen ist Best-effort: Ein erfolgreicher Schreibvorgang bleibt
  // auch dann ein Erfolg, wenn das Aufräumen scheitert.
  try {
    const db = await openCacheDb();
    try {
      await pruneOldPlaces(db);
    } finally {
      db.close();
    }
  } catch {
    // ignoriert
  }
  return true;
}

export async function clearCache(): Promise<void> {
  try {
    const db = await openCacheDb();
    try {
      await db.clear(CACHE_STORE_NAME);
    } finally {
      db.close();
    }
  } catch {
    // ignoriert
  }
}

export async function deletePlaceCache(placeId: string): Promise<void> {
  try {
    const db = await openCacheDb();
    try {
      const keys = await db.getAllKeys(CACHE_STORE_NAME);
      for (const key of keys) {
        if (typeof key === 'string' && placeIdOfKey(key) === placeId) {
          await db.delete(CACHE_STORE_NAME, key);
        }
      }
    } finally {
      db.close();
    }
  } catch {
    // ignoriert
  }
}

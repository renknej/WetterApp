import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CACHE_SCHEMA_VERSION, clearCache, deletePlaceCache, readCache, writeCache } from './cache';

function deleteDatabase(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase('wetter-cache');
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

beforeEach(async () => {
  await deleteDatabase();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('cache', () => {
  it('Roundtrip: Schreiben und Lesen liefert Envelope mit fetchedAt und timezone', async () => {
    const before = Date.now();
    await expect(
      writeCache('geo:1', 'forecast', { temp: 21 }, { timezone: 'Europe/Berlin' }),
    ).resolves.toBe(true);
    const after = Date.now();
    const entry = await readCache<{ temp: number }>('geo:1', 'forecast');
    expect(entry).not.toBeNull();
    expect(entry?.schemaVersion).toBe(CACHE_SCHEMA_VERSION);
    expect(entry?.data).toEqual({ temp: 21 });
    expect(entry?.timezone).toBe('Europe/Berlin');
    expect(entry?.fetchedAt).toBeGreaterThanOrEqual(before);
    expect(entry?.fetchedAt).toBeLessThanOrEqual(after);
  });

  it('liefert null für fehlenden Eintrag', async () => {
    await expect(readCache('geo:unbekannt', 'air')).resolves.toBeNull();
  });

  it('löscht Einträge mit abweichender Schema-Version', async () => {
    await writeCache('geo:2', 'air', { pm10: 5 });
    const db = await openDB('wetter-cache', 1);
    try {
      const stored = (await db.get('entries', 'geo:2::air')) as Record<string, unknown>;
      await db.put('entries', { ...stored, schemaVersion: 999 });
    } finally {
      db.close();
    }
    await expect(readCache('geo:2', 'air')).resolves.toBeNull();
    const db2 = await openDB('wetter-cache', 1);
    try {
      await expect(db2.get('entries', 'geo:2::air')).resolves.toBeUndefined();
    } finally {
      db2.close();
    }
  });

  it('behält höchstens 8 verschiedene Orte (ältester wird aufgeräumt)', async () => {
    let tick = 1_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (tick += 1_000));
    for (let i = 0; i < 9; i++) {
      await expect(writeCache(`geo:${i}`, 'forecast', { i })).resolves.toBe(true);
    }
    await expect(readCache('geo:0', 'forecast')).resolves.toBeNull();
    for (let i = 1; i < 9; i++) {
      expect((await readCache(`geo:${i}`, 'forecast'))?.data).toEqual({ i });
    }
  });

  it('clearCache leert den Store', async () => {
    await writeCache('geo:3', 'pollen', { birch: 1 });
    await clearCache();
    await expect(readCache('geo:3', 'pollen')).resolves.toBeNull();
  });

  it('deletePlaceCache entfernt nur den betreffenden Ort', async () => {
    await writeCache('geo:4', 'forecast', { a: 1 });
    await writeCache('geo:4', 'air', { b: 2 });
    await writeCache('geo:5', 'forecast', { c: 3 });
    await deletePlaceCache('geo:4');
    await expect(readCache('geo:4', 'forecast')).resolves.toBeNull();
    await expect(readCache('geo:4', 'air')).resolves.toBeNull();
    expect((await readCache('geo:5', 'forecast'))?.data).toEqual({ c: 3 });
  });

  it('fängt Schreibfehler (Quota) ab und gibt false zurück', async () => {
    const original = globalThis.indexedDB;
    Object.defineProperty(globalThis, 'indexedDB', {
      configurable: true,
      value: {
        open() {
          throw new DOMException('QuotaExceededError', 'QuotaExceededError');
        },
      },
    });
    try {
      await expect(writeCache('geo:6', 'forecast', { x: 1 })).resolves.toBe(false);
      await expect(readCache('geo:6', 'forecast')).resolves.toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: original });
    }
  });
});

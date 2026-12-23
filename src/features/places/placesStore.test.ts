import { beforeEach, describe, expect, it } from 'vitest';
import type { Place } from '../../domain/types';
import {
  MAX_PLACES,
  PLACES_STORAGE_KEY,
  addPlace,
  findPlace,
  loadPlacesState,
  movePlace,
  removePlace,
  savePlacesState,
  setActivePlace,
  type PlacesState,
} from './placesStore';

let seq = 0;
function makePlace(overrides: Partial<Place> = {}): Place {
  seq += 1;
  return {
    id: `geo:${seq}`,
    kind: 'search',
    name: `Ort ${seq}`,
    latitude: 52.52,
    longitude: 13.405,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

const empty: PlacesState = { places: [], activeId: null };

beforeEach(() => {
  localStorage.clear();
});

describe('placesStore', () => {
  it('dedupliziert über gleiche id', () => {
    const place = makePlace({ id: 'geo:berlin' });
    const state = addPlace(empty, place);
    expect(addPlace(state, { ...place, name: 'Anders' })).toBe(state);
  });

  it('dedupliziert bei gleichem normalisiertem Namen und < 1 km Abstand', () => {
    const berlin = makePlace({ id: 'geo:1', name: 'Berlin', latitude: 52.52, longitude: 13.405 });
    const state = addPlace(empty, berlin);
    // ca. 0,4 km nördlich, Name nur in Schreibweise unterschiedlich
    const naehe = makePlace({
      id: 'geo:2',
      name: '  berlin ',
      latitude: 52.5236,
      longitude: 13.405,
    });
    expect(addPlace(state, naehe)).toBe(state);
  });

  it('kein Duplikat bei gleichem Namen, aber > 1 km Abstand', () => {
    const a = makePlace({ id: 'geo:1', name: 'Berlin', latitude: 52.52, longitude: 13.405 });
    const b = makePlace({ id: 'geo:2', name: 'Berlin', latitude: 52.6, longitude: 13.405 });
    expect(addPlace(addPlace(empty, a), b).places).toHaveLength(2);
  });

  it('kein Duplikat bei Nähe, aber anderem Namen', () => {
    const a = makePlace({ id: 'geo:1', name: 'Berlin', latitude: 52.52, longitude: 13.405 });
    const b = makePlace({ id: 'geo:2', name: 'Hamburg', latitude: 52.5201, longitude: 13.4051 });
    expect(addPlace(addPlace(empty, a), b).places).toHaveLength(2);
  });

  it('respektiert das Limit von 12', () => {
    let state = empty;
    for (let i = 0; i < MAX_PLACES; i++) {
      state = addPlace(state, makePlace({ name: `Ort ${i}`, latitude: 50 + i, longitude: 10 + i }));
    }
    expect(state.places).toHaveLength(12);
    expect(addPlace(state, makePlace({ name: 'Zusatz', latitude: 0, longitude: 0 }))).toBe(state);
  });

  it('verschiebt Orte und beachtet die Grenzen', () => {
    const a = makePlace({ id: 'a', name: 'A', latitude: 50, longitude: 10 });
    const b = makePlace({ id: 'b', name: 'B', latitude: 51, longitude: 11 });
    const state = addPlace(addPlace(empty, a), b);
    expect(movePlace(state, 'a', -1)).toBe(state);
    expect(movePlace(state, 'b', 1)).toBe(state);
    expect(movePlace(state, 'a', 1).places.map((p) => p.id)).toEqual(['b', 'a']);
    expect(movePlace(state, 'unbekannt', 1)).toBe(state);
  });

  it('Löschen des aktiven Orts aktiviert den ersten verbleibenden Ort', () => {
    const a = makePlace({ id: 'a', name: 'A', latitude: 50, longitude: 10 });
    const b = makePlace({ id: 'b', name: 'B', latitude: 51, longitude: 11 });
    const c = makePlace({ id: 'c', name: 'C', latitude: 52, longitude: 12 });
    let state = addPlace(addPlace(addPlace(empty, a), b), c);
    state = setActivePlace(state, 'b');
    const next = removePlace(state, 'b');
    expect(next.places.map((p) => p.id)).toEqual(['a', 'c']);
    expect(next.activeId).toBe('a');
    expect(removePlace(setActivePlace(state, 'c'), 'c').activeId).toBe('a');
    expect(removePlace(addPlace(empty, a), 'a').activeId).toBeNull();
  });

  it('Löschen eines inaktiven Orts lässt den aktiven Ort bestehen', () => {
    const a = makePlace({ id: 'a', name: 'A', latitude: 50, longitude: 10 });
    const b = makePlace({ id: 'b', name: 'B', latitude: 51, longitude: 11 });
    const state = setActivePlace(addPlace(addPlace(empty, a), b), 'b');
    expect(removePlace(state, 'a').activeId).toBe('b');
  });

  it('setActivePlace ignoriert unbekannte ids', () => {
    const state = addPlace(empty, makePlace({ id: 'a' }));
    expect(setActivePlace(state, 'unbekannt')).toBe(state);
    expect(setActivePlace(state, 'a').activeId).toBe('a');
  });

  it('findPlace findet Orte und gibt undefined für unbekannte ids zurück', () => {
    const place = makePlace({ id: 'a' });
    const state = addPlace(empty, place);
    expect(findPlace(state, 'a')).toBe(place);
    expect(findPlace(state, 'x')).toBeUndefined();
  });

  it('persistiert und lädt den Zustand wieder', () => {
    const state = addPlace(empty, makePlace({ id: 'a', name: 'Berlin' }));
    savePlacesState(state);
    expect(localStorage.getItem(PLACES_STORAGE_KEY)).toContain('Berlin');
    expect(loadPlacesState()).toEqual(state);
  });

  it('liefert leeren Zustand bei fehlenden oder defekten Daten', () => {
    expect(loadPlacesState()).toEqual({ places: [], activeId: null });
    localStorage.setItem(PLACES_STORAGE_KEY, '{kaputt');
    expect(loadPlacesState()).toEqual({ places: [], activeId: null });
    localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify({ places: 'x', activeId: 'a' }));
    expect(loadPlacesState()).toEqual({ places: [], activeId: null });
  });
});

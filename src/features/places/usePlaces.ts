import { useSyncExternalStore } from 'react';
import type { Place } from '../../domain/types';
import {
  PLACES_CHANGED_EVENT,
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

// getSnapshot muss für unveränderte Daten denselben Referenzzustand
// liefern, daher wird der letzte Rohwert mit dem geparsten Zustand gecacht.
let cachedRaw: string | null | undefined;
let cachedState: PlacesState | undefined;

function getSnapshot(): PlacesState {
  let raw: string | null;
  try {
    raw = localStorage.getItem(PLACES_STORAGE_KEY);
  } catch {
    raw = null;
  }
  if (raw === cachedRaw && cachedState !== undefined) return cachedState;
  cachedRaw = raw;
  cachedState = loadPlacesState();
  return cachedState;
}

function subscribe(onStoreChange: () => void): () => void {
  const handleCustom = () => onStoreChange();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PLACES_STORAGE_KEY) onStoreChange();
  };
  window.addEventListener(PLACES_CHANGED_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(PLACES_CHANGED_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

function commit(next: PlacesState, previous: PlacesState): boolean {
  if (next === previous) return false;
  savePlacesState(next);
  window.dispatchEvent(new CustomEvent(PLACES_CHANGED_EVENT));
  return true;
}

export interface UsePlacesResult {
  state: PlacesState;
  places: Place[];
  activeId: string | null;
  activePlace: Place | undefined;
  add: (place: Place) => boolean;
  remove: (id: string) => boolean;
  move: (id: string, direction: -1 | 1) => boolean;
  setActive: (id: string) => boolean;
  addPlace: (place: Place) => boolean;
  removePlace: (id: string) => boolean;
  movePlace: (id: string, direction: -1 | 1) => boolean;
  setActivePlace: (id: string) => boolean;
  findPlace: (id: string) => Place | undefined;
}

export function usePlaces(): UsePlacesResult {
  const state = useSyncExternalStore(subscribe, getSnapshot);

  const add = (place: Place) => {
    const base = loadPlacesState();
    return commit(addPlace(base, place), base);
  };
  const remove = (id: string) => {
    const base = loadPlacesState();
    return commit(removePlace(base, id), base);
  };
  const move = (id: string, direction: -1 | 1) => {
    const base = loadPlacesState();
    return commit(movePlace(base, id, direction), base);
  };
  const setActive = (id: string) => {
    const base = loadPlacesState();
    return commit(setActivePlace(base, id), base);
  };

  return {
    state,
    places: state.places,
    activeId: state.activeId,
    activePlace: findPlace(state, state.activeId ?? ''),
    add,
    remove,
    move,
    setActive,
    addPlace: add,
    removePlace: remove,
    movePlace: move,
    setActivePlace: setActive,
    findPlace: (id: string) => findPlace(state, id),
  };
}

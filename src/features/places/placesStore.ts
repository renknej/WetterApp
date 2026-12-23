import type { Place } from '../../domain/types';

export const PLACES_STORAGE_KEY = 'wetter.places.v1';
export const PLACES_CHANGED_EVENT = 'wetter:places-changed';
export const MAX_PLACES = 12;

export interface PlacesState {
  places: Place[];
  activeId: string | null;
}

export const EMPTY_PLACES_STATE: PlacesState = { places: [], activeId: null };

function normalizeName(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
}

/** Entfernung in Kilometern nach der Haversine-Formel. */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

function isPlace(value: unknown): value is Place {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    (p.kind === 'search' || p.kind === 'current') &&
    typeof p.name === 'string' &&
    typeof p.latitude === 'number' &&
    Number.isFinite(p.latitude) &&
    typeof p.longitude === 'number' &&
    Number.isFinite(p.longitude) &&
    typeof p.createdAt === 'number' &&
    Number.isFinite(p.createdAt)
  );
}

function isDuplicate(state: PlacesState, place: Place): boolean {
  const normalized = normalizeName(place.name);
  return state.places.some(
    (existing) =>
      existing.id === place.id ||
      (normalizeName(existing.name) === normalized &&
        haversineKm(existing.latitude, existing.longitude, place.latitude, place.longitude) < 1),
  );
}

/** Fügt einen Ort hinzu; bei Duplikat oder Limit wird der Zustand unverändert zurückgegeben. */
export function addPlace(state: PlacesState, place: Place): PlacesState {
  if (state.places.length >= MAX_PLACES || isDuplicate(state, place)) return state;
  return {
    places: [...state.places, place],
    activeId: state.activeId ?? place.id,
  };
}

export function removePlace(state: PlacesState, id: string): PlacesState {
  if (!state.places.some((p) => p.id === id)) return state;
  const places = state.places.filter((p) => p.id !== id);
  return {
    places,
    activeId: state.activeId === id ? (places[0]?.id ?? null) : state.activeId,
  };
}

export function movePlace(state: PlacesState, id: string, direction: -1 | 1): PlacesState {
  const index = state.places.findIndex((p) => p.id === id);
  const target = index + direction;
  if (index === -1 || target < 0 || target >= state.places.length) return state;
  const places = [...state.places];
  [places[index], places[target]] = [places[target], places[index]];
  return { places, activeId: state.activeId };
}

export function setActivePlace(state: PlacesState, id: string): PlacesState {
  if (!state.places.some((p) => p.id === id) || state.activeId === id) return state;
  return { places: state.places, activeId: id };
}

export function findPlace(state: PlacesState, id: string): Place | undefined {
  return state.places.find((p) => p.id === id);
}

export function loadPlacesState(): PlacesState {
  try {
    const raw = localStorage.getItem(PLACES_STORAGE_KEY);
    if (!raw) return { places: [], activeId: null };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { places: [], activeId: null };
    const { places, activeId } = parsed as Record<string, unknown>;
    if (!Array.isArray(places)) return { places: [], activeId: null };
    const valid = places.filter(isPlace);
    return {
      places: valid,
      activeId:
        typeof activeId === 'string' && valid.some((p) => p.id === activeId) ? activeId : null,
    };
  } catch {
    return { places: [], activeId: null };
  }
}

export function savePlacesState(state: PlacesState): void {
  try {
    localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Persistenz ist Best-effort (z. B. Storage voll).
  }
}

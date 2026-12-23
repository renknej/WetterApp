import { useId, useState } from 'react';
import { useGeocode } from '../../api/queries';
import { useDebouncedValue } from '../../components/useDebouncedValue';
import type { GeoResult, Place } from '../../domain/types';

export interface PlaceSearchProps {
  onSelect: (place: Place) => void;
}

function toPlace(result: GeoResult): Place {
  return {
    id: result.id ? `geo:${result.id}` : `geo:${result.latitude},${result.longitude}`,
    kind: 'search',
    name: result.name,
    admin1: result.admin1,
    country: result.country,
    countryCode: result.countryCode,
    latitude: result.latitude,
    longitude: result.longitude,
    timezone: result.timezone,
    createdAt: Date.now(),
  };
}

export function PlaceSearch({ onSelect }: PlaceSearchProps) {
  const inputId = useId();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 300);
  const trimmed = debouncedQuery.trim();
  const { data, isPending, isError, refetch } = useGeocode(trimmed);

  const showResults = trimmed.length >= 2;
  const loading = showResults && isPending;
  const error = showResults && isError;
  const results = data ?? [];
  const empty = showResults && !isPending && !isError && results.length === 0;

  return (
    <div>
      <label htmlFor={inputId}>Ort oder Postleitzahl suchen</label>
      <input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoComplete="off"
      />
      <p>Mindestens 2 Zeichen eingeben</p>
      <div aria-live="polite">
        {loading && <p>Suche läuft …</p>}
        {error && (
          <>
            <p>Suche fehlgeschlagen.</p>
            <button type="button" onClick={() => void refetch()}>
              Erneut versuchen
            </button>
          </>
        )}
        {empty && <p>Keine Orte gefunden.</p>}
      </div>
      {showResults && !loading && !error && results.length > 0 && (
        <ul>
          {results.map((result) => (
            <li key={result.id ?? `${result.latitude},${result.longitude}`}>
              <button type="button" onClick={() => onSelect(toPlace(result))}>
                {result.name}
                {result.admin1 ? `, ${result.admin1}` : ''}
                {result.country ? `, ${result.country}` : ''}
                {result.population !== undefined
                  ? ` (${result.population.toLocaleString('de-DE')})`
                  : ''}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

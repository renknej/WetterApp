import { useNavigate } from 'react-router-dom';
import type { Place } from '../../domain/types';
import { MAX_PLACES } from './placesStore';
import { OfflineBanner } from '../../components/OfflineBanner';
import { LocationButton } from './LocationButton';
import { PlaceSearch } from './PlaceSearch';
import { usePlaces } from './usePlaces';

function regionLabel(place: Place): string {
  return [place.admin1, place.country].filter(Boolean).join(', ');
}

export function PlacesPage() {
  const navigate = useNavigate();
  const { places, activeId, add, remove, move } = usePlaces();
  const atLimit = places.length >= MAX_PLACES;

  function handleSelect(place: Place) {
    add(place);
  }

  const activePlace = places.find((place) => place.id === activeId);

  return (
    <div>
      <OfflineBanner variant="plain" timezone={activePlace?.timezone ?? 'Europe/Berlin'} />
      <h1>Orte</h1>
      <p>
        {places.length} von {MAX_PLACES} Orten
      </p>
      {atLimit && (
        <p role="alert">
          Maximal 12 Orte gespeichert. Entferne einen Ort, um einen neuen hinzuzufügen.
        </p>
      )}
      <PlaceSearch onSelect={handleSelect} />
      <LocationButton onLocated={handleSelect} />
      {places.length === 0 ? (
        <p>Noch keine Orte gespeichert.</p>
      ) : (
        <ul>
          {places.map((place, index) => (
            <li key={place.id}>
              <span>{place.name}</span>
              {regionLabel(place) && <span>{`, ${regionLabel(place)}`}</span>}
              {activeId === place.id && <span> (aktiv)</span>}
              <button
                type="button"
                aria-label={`Anzeigen: ${place.name}`}
                onClick={() => navigate(`/ort/${encodeURIComponent(place.id)}`)}
              >
                Anzeigen
              </button>
              <button
                type="button"
                aria-label={`Nach oben: ${place.name}`}
                disabled={index === 0}
                onClick={() => move(place.id, -1)}
              >
                Nach oben
              </button>
              <button
                type="button"
                aria-label={`Nach unten: ${place.name}`}
                disabled={index === places.length - 1}
                onClick={() => move(place.id, 1)}
              >
                Nach unten
              </button>
              <button
                type="button"
                aria-label={`Entfernen: ${place.name}`}
                onClick={() => remove(place.id)}
              >
                Entfernen
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

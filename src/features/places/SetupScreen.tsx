import { useNavigate } from 'react-router-dom';
import type { Place } from '../../domain/types';
import { LocationButton } from './LocationButton';
import { PlaceSearch } from './PlaceSearch';
import { usePlaces } from './usePlaces';

const EXAMPLE_PLACES: Place[] = [
  {
    id: 'example:berlin',
    kind: 'search',
    name: 'Berlin',
    admin1: 'Berlin',
    country: 'Deutschland',
    countryCode: 'DE',
    latitude: 52.52,
    longitude: 13.405,
    timezone: 'Europe/Berlin',
    createdAt: Date.now(),
  },
  {
    id: 'example:hamburg',
    kind: 'search',
    name: 'Hamburg',
    admin1: 'Hamburg',
    country: 'Deutschland',
    countryCode: 'DE',
    latitude: 53.5511,
    longitude: 9.9937,
    timezone: 'Europe/Berlin',
    createdAt: Date.now(),
  },
  {
    id: 'example:muenchen',
    kind: 'search',
    name: 'München',
    admin1: 'Bayern',
    country: 'Deutschland',
    countryCode: 'DE',
    latitude: 48.1371,
    longitude: 11.582,
    timezone: 'Europe/Berlin',
    createdAt: Date.now(),
  },
];

export function SetupScreen() {
  const navigate = useNavigate();
  const { add, setActive, findPlace } = usePlaces();

  function handlePlace(place: Place) {
    const added = add(place);
    if (!added && findPlace(place.id) === undefined) return;
    setActive(place.id);
    navigate(`/ort/${encodeURIComponent(place.id)}`);
  }

  return (
    <div>
      <h1>Wetter</h1>
      <p>Wähle einen Ort, um das Wetter zu sehen – oder verwende deinen Standort.</p>
      <PlaceSearch onSelect={handlePlace} />
      <LocationButton onLocated={handlePlace} />
      <section aria-label="Beispielorte">
        <h2>Beispielorte</h2>
        <ul>
          {EXAMPLE_PLACES.map((place) => (
            <li key={place.id}>
              <button type="button" onClick={() => handlePlace(place)}>
                {place.name}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

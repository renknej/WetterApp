import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { GEOCODING_BASE_URL, REVERSE_GEOCODING_BASE_URL } from './endpoints';
import { reverseGeocode, searchPlaces } from './geocoding';
import { server } from '../test/server';
import { geocodingFixture, reverseGeocodingFixture } from '../test/fixtures';

describe('searchPlaces', () => {
  it('sendet die Suchparameter und mappt Ergebnisse', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(GEOCODING_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json(geocodingFixture);
      }),
    );

    const results = await searchPlaces('Berlin');

    expect(seen!.searchParams.get('name')).toBe('Berlin');
    expect(seen!.searchParams.get('count')).toBe('8');
    expect(seen!.searchParams.get('language')).toBe('de');
    expect(seen!.searchParams.get('format')).toBe('json');
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      id: '2867784',
      name: 'Berlin',
      admin1: 'Berlin',
      country: 'Deutschland',
      countryCode: 'DE',
      latitude: 52.52437,
      timezone: 'Europe/Berlin',
      population: 3644826,
    });
  });

  it('liefert [] bei fehlendem results-Feld', async () => {
    server.use(http.get(GEOCODING_BASE_URL, () => HttpResponse.json({ generationtime_ms: 1 })));
    await expect(searchPlaces('Unbekannt')).resolves.toEqual([]);
  });
});

describe('reverseGeocode', () => {
  it('sendet Koordinaten, Sprache und liefert Land/Region normalisiert', async () => {
    let seen: URL | undefined;
    server.use(
      http.get(REVERSE_GEOCODING_BASE_URL, ({ request }) => {
        seen = new URL(request.url);
        return HttpResponse.json({
          ...reverseGeocodingFixture,
          countryCode: ' de ',
        });
      }),
    );

    await expect(reverseGeocode(52.52, 13.405)).resolves.toEqual({
      admin1: 'Berlin',
      country: 'Deutschland',
      countryCode: 'DE',
    });
    expect(seen!.searchParams.get('latitude')).toBe('52.5200');
    expect(seen!.searchParams.get('longitude')).toBe('13.4050');
    expect(seen!.searchParams.get('localityLanguage')).toBe('de');
  });

  it('liefert null ohne Ländercode in der Antwort', async () => {
    server.use(
      http.get(REVERSE_GEOCODING_BASE_URL, () =>
        HttpResponse.json({ countryName: 'Deutschland' }),
      ),
    );
    await expect(reverseGeocode(52.52, 13.405)).resolves.toBeNull();
  });

  it('wirft bei HTTP-Fehler (Aufrufer behandelt es als optional)', async () => {
    server.use(
      http.get(REVERSE_GEOCODING_BASE_URL, () => new HttpResponse(null, { status: 429 })),
    );
    await expect(reverseGeocode(52.52, 13.405)).rejects.toThrow('HTTP 429');
  });
});

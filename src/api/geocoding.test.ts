import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { GEOCODING_BASE_URL } from './endpoints';
import { searchPlaces } from './geocoding';
import { server } from '../test/server';
import { geocodingFixture } from '../test/fixtures';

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

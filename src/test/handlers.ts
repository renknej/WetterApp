import { http, HttpResponse } from 'msw';
import {
  AIR_QUALITY_BASE_URL,
  DWD_WFS_URL,
  ENSEMBLE_BASE_URL,
  FORECAST_BASE_URL,
  GEOCODING_BASE_URL,
  REVERSE_GEOCODING_BASE_URL,
} from '../api/endpoints';
import {
  airQualityFixture,
  dwdWarningsFixture,
  ensembleFixture,
  forecastFixture,
  geocodingFixture,
  pollenFixture,
  reverseGeocodingFixture,
  wmsCapabilitiesXml,
} from './fixtures';

export const handlers = [
  http.get(FORECAST_BASE_URL, () => HttpResponse.json(forecastFixture)),
  http.get(ENSEMBLE_BASE_URL, () => HttpResponse.json(ensembleFixture)),
  http.get(GEOCODING_BASE_URL, () => HttpResponse.json(geocodingFixture)),
  http.get(REVERSE_GEOCODING_BASE_URL, () => HttpResponse.json(reverseGeocodingFixture)),
  http.get(AIR_QUALITY_BASE_URL, ({ request }) => {
    const current = new URL(request.url).searchParams.get('current') ?? '';
    return HttpResponse.json(current.includes('pollen') ? pollenFixture : airQualityFixture);
  }),
  http.get(DWD_WFS_URL, () => HttpResponse.json(dwdWarningsFixture)),
  http.get(
    ({ request }) => new URL(request.url).searchParams.get('request') === 'GetCapabilities',
    () =>
      HttpResponse.text(wmsCapabilitiesXml, {
        headers: { 'Content-Type': 'application/xml' },
      }),
  ),
];

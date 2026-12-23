/**
 * Deterministische Roh-API-Fixtures für die Playwright-E2E-Tests.
 * Alle Zeitstempel sind Epoch-Sekunden. Die Verankerung liegt im Jahr 2030,
 * damit DWD-Warnungen gegenüber der echten Systemzeit aktiv bleiben.
 */

export const FIXTURE_EPOCH_SEC = Date.UTC(2030, 5, 15, 12, 0, 0) / 1000;

const DAY_START_SEC = Math.floor(FIXTURE_EPOCH_SEC / 86_400) * 86_400;

function range(count: number, step: number, start: number): number[] {
  return Array.from({ length: count }, (_, index) => start + index * step);
}

function values(count: number, fn: (index: number) => number | null): Array<number | null> {
  return Array.from({ length: count }, (_, index) => fn(index));
}

export const forecastFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 0.42,
  utc_offset_seconds: 7200,
  timezone: 'Europe/Berlin',
  current: {
    time: FIXTURE_EPOCH_SEC,
    temperature_2m: 4.2,
    relative_humidity_2m: 81,
    apparent_temperature: 1.8,
    is_day: 1,
    precipitation: 0,
    rain: 0,
    showers: 0,
    snowfall: 0,
    weather_code: 3,
    cloud_cover: 92,
    pressure_msl: 1015.4,
    surface_pressure: 1012.1,
    wind_speed_10m: 14.2,
    wind_direction_10m: 240,
    wind_gusts_10m: 28.6,
  },
  hourly: {
    time: range(120, 3600, FIXTURE_EPOCH_SEC),
    temperature_2m: values(120, (i) => 4.2 + ((i % 12) - 6) * 0.3),
    apparent_temperature: values(120, (i) => 1.8 + ((i % 12) - 6) * 0.3),
    relative_humidity_2m: values(120, (i) => 80 - (i % 10)),
    dew_point_2m: values(120, (i) => 1.9 + ((i % 12) - 6) * 0.2),
    precipitation_probability: values(120, (i) => (i % 5) * 10),
    precipitation: values(120, (i) => (i % 7 === 0 ? 0.1 : 0)),
    rain: values(120, (i) => (i % 7 === 0 ? 0.1 : 0)),
    showers: values(120, () => 0),
    snowfall: values(120, () => 0),
    weather_code: values(120, (i) => (i % 4 === 0 ? 51 : 3)),
    pressure_msl: values(120, (i) => 1015.4 - i * 0.02),
    cloud_cover: values(120, (i) => 92 - (i % 20)),
    visibility: values(120, () => 24000),
    wind_speed_10m: values(120, (i) => 14.2 - (i % 8) * 0.3),
    wind_direction_10m: values(120, (i) => 240 - i),
    wind_gusts_10m: values(120, (i) => 28.6 - (i % 8) * 0.4),
    uv_index: values(120, (i) => (i % 12) / 24),
    is_day: values(120, (i) => ((i % 24) >= 6 && (i % 24) < 20 ? 1 : 0)),
  },
  minutely_15: {
    time: range(8, 900, FIXTURE_EPOCH_SEC),
    precipitation: values(8, (i) => (i % 3 === 0 ? 0.05 : 0)),
    weather_code: values(8, (i) => (i % 3 === 0 ? 51 : 3)),
  },
  daily: {
    time: range(10, 86_400, DAY_START_SEC),
    weather_code: values(10, (i) => (i % 3 === 0 ? 51 : 3)),
    temperature_2m_max: values(10, (i) => 6.4 + i * 0.2),
    temperature_2m_min: values(10, (i) => 2.3 + i * 0.1),
    apparent_temperature_max: values(10, (i) => 4.1 + i * 0.2),
    apparent_temperature_min: values(10, (i) => 0.9 + i * 0.1),
    sunrise: range(10, 86_400, DAY_START_SEC + 5 * 3600 + 30 * 60),
    sunset: range(10, 86_400, DAY_START_SEC + 21 * 3600 + 10 * 60),
    daylight_duration: values(10, () => 15.6 * 3600),
    sunshine_duration: values(10, (i) => i * 1800),
    uv_index_max: values(10, (i) => 2 + (i % 5)),
    precipitation_sum: values(10, (i) => (i % 3 === 0 ? 0.6 : 0)),
    rain_sum: values(10, (i) => (i % 3 === 0 ? 0.6 : 0)),
    showers_sum: values(10, () => 0),
    snowfall_sum: values(10, () => 0),
    precipitation_hours: values(10, (i) => (i % 3 === 0 ? 2 : 0)),
    precipitation_probability_max: values(10, (i) => (i % 3 === 0 ? 60 : 10)),
    wind_speed_10m_max: values(10, (i) => 18 + (i % 4)),
    wind_gusts_10m_max: values(10, (i) => 32 + (i % 5)),
    wind_direction_10m_dominant: values(10, (i) => 240 + i * 3),
  },
};

export const ensembleFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 1.2,
  utc_offset_seconds: 7200,
  timezone: 'Europe/Berlin',
  hourly: {
    time: range(120, 3600, FIXTURE_EPOCH_SEC),
    temperature_2m: values(120, (i) => 4.2 + ((i % 12) - 6) * 0.3),
    temperature_2m_member01: values(120, (i) => 3.2 + ((i % 12) - 6) * 0.3),
    temperature_2m_member02: values(120, (i) => 5.2 + ((i % 12) - 6) * 0.3),
  },
};

export const geocodingResults = [
  {
    id: 2867784,
    name: 'Berlin',
    latitude: 52.52,
    longitude: 13.405,
    admin1: 'Berlin',
    country: 'Deutschland',
    country_code: 'DE',
    timezone: 'Europe/Berlin',
    population: 3644826,
    elevation: 38,
  },
  {
    id: 2911298,
    name: 'Bern',
    latitude: 46.9481,
    longitude: 7.4487,
    admin1: 'Bern',
    country: 'Schweiz',
    country_code: 'CH',
    timezone: 'Europe/Zurich',
    population: 133900,
    elevation: 542,
  },
  {
    id: 6549590,
    name: 'Hamburg',
    latitude: 53.5511,
    longitude: 9.9937,
    admin1: 'Hamburg',
    country: 'Deutschland',
    country_code: 'DE',
    timezone: 'Europe/Berlin',
    population: 1907162,
    elevation: 6,
  },
];

export const airQualityFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 0.3,
  utc_offset_seconds: 7200,
  timezone: 'Europe/Berlin',
  current: {
    time: FIXTURE_EPOCH_SEC,
    european_aqi: 42,
    us_aqi: 38,
    pm10: 12.4,
    pm2_5: 8.1,
    carbon_monoxide: 210,
    nitrogen_dioxide: 18.6,
    sulphur_dioxide: 1.2,
    ozone: 64.3,
  },
};

export const pollenFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 0.3,
  utc_offset_seconds: 7200,
  timezone: 'Europe/Berlin',
  current: {
    time: FIXTURE_EPOCH_SEC,
    alder_pollen: 0.4,
    birch_pollen: 1.2,
    grass_pollen: 0.0,
    mugwort_pollen: 0.2,
    olive_pollen: 0.0,
    ragweed_pollen: 0.1,
  },
};

const warningFeature = (
  properties: Record<string, string | number>,
): { type: string; properties: Record<string, string | number> } => ({
  type: 'Feature',
  properties,
});

export const dwdWarningsFixture = {
  type: 'FeatureCollection',
  features: [
    warningFeature({
      IDENTIFIER: 'E2E-ACTIVE-1',
      EVENT: 'Wetterwarnung: Windböen',
      HEADLINE: 'Windböen in Berlin',
      DESCRIPTION: 'Starke Windböen bis 70 km/h.',
      INSTRUCTION: 'Sichern Sie lose Gegenstände.',
      SEVERITY: 'Severe',
      URGENCY: 'Immediate',
      RESPONSETYPE: 'Alert',
      ONSET: Date.UTC(2026, 0, 1, 0, 0, 0) / 1000,
      EXPIRES: Date.UTC(2030, 5, 15, 20, 0, 0) / 1000,
    }),
    warningFeature({
      IDENTIFIER: 'E2E-PREPARE-1',
      EVENT: 'Vorabinformation: Regen',
      HEADLINE: 'Schwere Gewitter möglich',
      DESCRIPTION: 'Vorabinformation über mögliche Gewitter.',
      INSTRUCTION: 'Informationen verfolgen.',
      SEVERITY: 'Moderate',
      URGENCY: 'Future',
      RESPONSETYPE: 'Prepare',
      ONSET: Date.UTC(2030, 5, 15, 14, 0, 0) / 1000,
      EXPIRES: Date.UTC(2030, 5, 15, 22, 0, 0) / 1000,
    }),
    warningFeature({
      IDENTIFIER: 'E2E-EXPIRED-1',
      EVENT: 'Abgelaufene Warnung',
      HEADLINE: 'Abgelaufen',
      DESCRIPTION: 'Diese Warnung ist abgelaufen.',
      INSTRUCTION: '',
      SEVERITY: 'Minor',
      URGENCY: 'Past',
      RESPONSETYPE: 'Alert',
      ONSET: Date.UTC(2026, 0, 1, 0, 0, 0) / 1000,
      EXPIRES: Date.UTC(2026, 0, 2, 0, 0, 0) / 1000,
    }),
  ],
};

export const wmsCapabilitiesXml = `<?xml version="1.0" encoding="UTF-8"?>
<WMS_Capabilities version="1.3.0" xmlns="http://www.opengis.net/wms" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Service><Name>WMS</Name><Title>DWD Wetterkarten</Title></Service>
  <Capability>
    <Layer><Title>DWD</Title>
      <Layer><Name>dwd:Icon-eu_reg00625_fd_sl_QFF</Name><Title>Wetterlage (Druck)</Title><Style><Name>icon-eu_reg00625_fd_sl_qff_isolines</Name></Style><Dimension name="time" units="ISO8601" default="2030-06-15T00:00:00Z">2030-06-15T00:00:00Z/2030-06-16T00:00:00Z/PT3H</Dimension></Layer>
      <Layer><Name>dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H</Name><Title>Niederschlag 3 h</Title><Style><Name>icon-eu_reg00625_fd_sl_totprec03h_lawa</Name></Style><Dimension name="time" units="ISO8601" default="2030-06-15T00:00:00Z">2030-06-15T00:00:00Z/2030-06-16T00:00:00Z/PT3H</Dimension></Layer>
      <Layer><Name>dwd:Niederschlagsradar</Name><Title>Radar</Title><Style><Name>niederschlagsradar</Name></Style><Dimension name="time" units="ISO8601" default="2030-06-15T10:00:00Z">2030-06-15T10:00:00Z/2030-06-15T12:00:00Z/PT5M</Dimension></Layer>
      <Layer><Name>dwd:Warnungen_Gemeinden_vereinigt</Name><Title>Warnungen</Title><Style><Name>Warnungen_Landkreise</Name></Style></Layer>
    </Layer>
  </Capability>
</WMS_Capabilities>`;

export const mapStyleFixture = {
  version: 8,
  sources: {},
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#F3F0E8' } },
  ],
};

/** 1×1 transparentes PNG als Buffer für WMS-GetMap-Antworten. */
export const transparentPngBuffer = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
  'base64',
);

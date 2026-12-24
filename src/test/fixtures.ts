/**
 * Kompakte, realistische Fixtures (Epoch-Sekunden, metrisch).
 * Berlin, Europe/Berlin (UTC+1 im Winter).
 */

export const forecastFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 0.42,
  utc_offset_seconds: 3600,
  timezone: 'Europe/Berlin',
  current: {
    time: 1767000000,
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
    time: [1767000000, 1767003600, 1767007200, 1767010800],
    temperature_2m: [4.2, 4.6, 5.1, 5.8],
    apparent_temperature: [1.8, 2.1, 2.6, 3.2],
    relative_humidity_2m: [81, 78, 74, 69],
    dew_point_2m: [1.9, 2.0, 2.1, 2.2],
    precipitation_probability: [10, 10, 20, 20],
    precipitation: [0, 0, 0.1, 0.2],
    rain: [0, 0, 0.1, 0.2],
    showers: [0, 0, 0, 0],
    snowfall: [0, 0, 0, 0],
    weather_code: [3, 3, 51, 51],
    pressure_msl: [1015.4, 1015.1, 1014.8, 1014.5],
    cloud_cover: [92, 90, 88, 85],
    visibility: [24000, 24000, 22000, 22000],
    wind_speed_10m: [14.2, 13.8, 13.1, 12.4],
    wind_direction_10m: [240, 238, 236, 234],
    wind_gusts_10m: [28.6, 27.1, 25.4, 24.0],
    uv_index: [0.1, 0.2, 0.3, 0.5],
    is_day: [1, 1, 1, 1],
  },
  minutely_15: {
    time: [1767000000, 1767000900],
    precipitation: [0, 0.05],
    weather_code: [3, 3],
  },
  daily: {
    time: [1766955600, 1767042000],
    weather_code: [3, 51],
    temperature_2m_max: [6.4, 7.1],
    temperature_2m_min: [2.3, 3.0],
    apparent_temperature_max: [3.9, 4.4],
    apparent_temperature_min: [0.1, 0.8],
    sunrise: [1766979600, 1767066000],
    sunset: [1767007800, 1767094200],
    daylight_duration: [28800, 29000],
    sunshine_duration: [3600, 5400],
    uv_index_max: [1.2, 1.5],
    precipitation_sum: [0.2, 1.4],
    rain_sum: [0.2, 1.4],
    showers_sum: [0, 0],
    snowfall_sum: [0, 0],
    precipitation_hours: [1, 3],
    precipitation_probability_max: [30, 60],
    wind_speed_10m_max: [18.5, 17.2],
    wind_gusts_10m_max: [31.4, 29.8],
    wind_direction_10m_dominant: [240, 235],
  },
};

export const ensembleFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 12.3,
  utc_offset_seconds: 3600,
  timezone: 'Europe/Berlin',
  hourly: {
    time: [1767000000, 1767003600, 1767007200],
    temperature_2m: [4.2, 4.6, 5.1],
    temperature_2m_member01: [4.0, 4.4, 4.9],
    temperature_2m_member02: [4.4, 4.8, null],
    precipitation: [0, 0, 0.1],
    precipitation_member01: [0, 0.1, 0.2],
    precipitation_member02: [0, 0, 0.3],
    wind_gusts_10m: [28.6, 27.1, 25.4],
    wind_gusts_10m_member01: [29.0, 27.5, 26.0],
    wind_gusts_10m_member02: [28.0, null, 24.9],
  },
};

// Systemzeitpunkt der DWD-/Pollen-Tests: 2026-12-22T12:00:00Z (Epoch-Sekunden 1797940800).
export const airQualityFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 0.31,
  utc_offset_seconds: 3600,
  timezone: 'Europe/Berlin',
  current: {
    time: 1797940800,
    european_aqi: 42,
    us_aqi: 58,
    pm10: 18.4,
    pm2_5: 11.2,
    carbon_monoxide: 312,
    nitrogen_dioxide: 23.7,
    sulphur_dioxide: 1.1,
    ozone: 84.5,
  },
};

export const pollenFixture = {
  latitude: 52.52,
  longitude: 13.405,
  generationtime_ms: 0.27,
  utc_offset_seconds: 3600,
  timezone: 'Europe/Berlin',
  current: {
    time: 1797940800,
    alder_pollen: 5,
    birch_pollen: 25,
    grass_pollen: 75,
    mugwort_pollen: null,
    olive_pollen: null,
    ragweed_pollen: 0,
  },
};

export const dwdWarningsFixture = {
  type: 'FeatureCollection',
  totalFeatures: 4,
  numberMatched: 4,
  numberReturned: 4,
  timeStamp: '2026-12-22T11:00:00Z',
  features: [
    {
      type: 'Feature',
      id: 'DWD-ACTIVE-1',
      properties: {
        IDENTIFIER: 'DWD-ACTIVE-1',
        EVENT: 'Windböen',
        SEVERITY: 'Severe',
        URGENCY: 'Immediate',
        RESPONSETYPE: 'Alert',
        ONSET: '2026-12-22T08:00:00Z',
        EXPIRES: '2026-12-22T20:00:00Z',
        HEADLINE: 'Windböen, gültig von 08:00 bis 20:00 Uhr',
        DESCRIPTION: 'Es treten schwere Böen auf.',
        INSTRUCTION: 'Sichere lose Gegenstände.',
        EC_II: 'EC_II',
        EC_GROUP: 'EC_GROUP',
      },
      geometry: null,
    },
    {
      type: 'Feature',
      id: 'DWD-PREPARE-1',
      properties: {
        IDENTIFIER: 'DWD-PREPARE-1',
        EVENT: 'Schnee',
        SEVERITY: 'Moderate',
        URGENCY: 'Future',
        RESPONSETYPE: 'Prepare',
        ONSET: '2026-12-22T14:00:00Z',
        EXPIRES: '2026-12-22T22:00:00Z',
        HEADLINE: 'Schnee, gültig von 14:00 bis 22:00 Uhr',
        DESCRIPTION: 'Es ist mit Schnee zu rechnen.',
        INSTRUCTION: 'Verkehrsteilnehmer sollten vorsichtig fahren.',
        EC_II: 'EC_II',
        EC_GROUP: 'EC_GROUP',
      },
      geometry: null,
    },
    {
      type: 'Feature',
      id: 'DWD-EXPIRED-1',
      properties: {
        IDENTIFIER: 'DWD-EXPIRED-1',
        EVENT: 'Glätte',
        SEVERITY: 'Extreme',
        URGENCY: 'Immediate',
        RESPONSETYPE: 'Alert',
        ONSET: '2026-12-22T06:00:00Z',
        EXPIRES: '2026-12-22T10:00:00Z',
        HEADLINE: 'Glätte, abgelaufen',
        DESCRIPTION: 'Abgelaufene Warnung.',
        INSTRUCTION: '',
        EC_II: 'EC_II',
        EC_GROUP: 'EC_GROUP',
      },
      geometry: null,
    },
    {
      type: 'Feature',
      id: 'DWD-OHNE-PROPERTIES',
      properties: null,
      geometry: null,
    },
  ],
};

/** Kleine WMS-GetCapabilities-Antwort (WMS 1.1.1) mit den vier im Auftrag genannten Layern. */
export const wmsCapabilitiesXml = `<?xml version="1.0" encoding="UTF-8"?>
<WMS_Capabilities xmlns="http://www.opengis.net/wms" version="1.1.1">
  <Capability>
    <Layer>
      <Title>DWD WMS</Title>
      <Layer>
        <Name>dwd:Icon-eu_reg00625_fd_sl_QFF</Name>
        <Title>Wetterlage QFF – übergrosses</Title>
        <Style><Name>icon-eu_reg00625_fd_sl_qff_isolines</Name></Style>
        <Dimension name="time" units="ISO8601">2026-12-21T00:00:00Z/2026-12-22T00:00:00Z/PT3H</Dimension>
      </Layer>
      <Layer>
        <Name>dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H</Name>
        <Title>Niederschlag 3 h</Title>
        <Style><Name>icon-eu_reg00625_fd_sl_totprec03h_lawa</Name></Style>
        <Dimension name="time" units="ISO8601">2026-12-21T00:00:00Z/2026-12-22T00:00:00Z/PT3H</Dimension>
      </Layer>
      <Layer>
        <Name>dwd:Niederschlagsradar</Name>
        <Title>Niederschlagsradar</Title>
        <Style><Name>niederschlagsradar</Name></Style>
        <Dimension name="time" units="ISO8601">2026-12-22T10:00:00Z/2026-12-22T12:00:00Z/PT5M</Dimension>
      </Layer>
      <Layer>
        <Name>dwd:Warnungen_Gemeinden_vereinigt</Name>
        <Title>Warnungen</Title>
        <Style><Name>Warnungen_Landkreise</Name></Style>
      </Layer>
    </Layer>
  </Capability>
</WMS_Capabilities>`;

export const reverseGeocodingFixture = {
  latitude: 52.52,
  longitude: 13.405,
  countryCode: 'DE',
  countryName: 'Deutschland',
  principalSubdivision: 'Berlin',
};

export const geocodingFixture = {
  generationtime_ms: 1.1,
  results: [
    {
      id: 2867784,
      name: 'Berlin',
      latitude: 52.52437,
      longitude: 13.41053,
      elevation: 38,
      feature_code: 'PPLC',
      country_code: 'DE',
      admin1_id: 916404,
      admin1: 'Berlin',
      timezone: 'Europe/Berlin',
      country: 'Deutschland',
      population: 3644826,
    },
    {
      id: 2657896,
      name: 'Bern',
      latitude: 46.94809,
      longitude: 7.44744,
      elevation: 542,
      feature_code: 'PPLC',
      country_code: 'CH',
      admin1_id: 2662396,
      admin1: 'Bern',
      timezone: 'Europe/Zurich',
      country: 'Schweiz',
      population: 133747,
    },
  ],
};

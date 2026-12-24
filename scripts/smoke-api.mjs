/**
 * Opt-in Smoke-Test für die echten (Live-)Endpunkte der Wetter-PWA.
 *
 * Start: `npm run smoke` (kein Teil von CI). Prüft nacheinander mit
 * Timeout je Request; ein Fehler bricht nicht ab — alle Prüfungen
 * laufen durch. Am Ende wird eine Tabelle ausgegeben und der
 * Exit-Code ist 1, wenn mindestens eine Prüfung fehlschlägt.
 *
 * Voraussetzung: Node >= 20 (globales `fetch`, `AbortSignal.timeout`).
 * Keine zusätzlichen Abhängigkeiten.
 *
 * CORS lässt sich in Node nicht vollständig prüfen: Die
 * `Access-Control-Allow-Origin`-Header werden nur ausgelesen und
 * ausgegeben, nicht als harten Fehler gewertet. Bitte zusätzlich
 * im Browser (DevTools/Playwright) bestätigen.
 */

const TIMEOUT_MS = 30_000;
const LATITUDE = '52.52';
const LONGITUDE = '13.41';

const FORECAST_BASE_URL = 'https://api.open-meteo.com/v1/forecast';
const ENSEMBLE_BASE_URL = 'https://ensemble-api.open-meteo.com/v1/ensemble';
const GEOCODING_BASE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const AIR_QUALITY_BASE_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const DWD_WFS_URL = 'https://maps.dwd.de/geoserver/ows';
const DWD_WMS_URL = 'https://maps.dwd.de/geoserver/dwd/wms';
const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const useColor = process.stdout.isTTY === true;
const COLOR_OK = useColor ? '\u001b[32m' : '';
const COLOR_FAIL = useColor ? '\u001b[31m' : '';
const COLOR_RESET = useColor ? '\u001b[0m' : '';

const results = [];

function buildUrl(base, params) {
  return `${base}?${new URLSearchParams(params).toString()}`;
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function fetchResponse(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response;
}

async function fetchJson(url) {
  const response = await fetchResponse(url);
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Antwort ist kein gültiges JSON');
  }
  return { data, response };
}

function accessControlAllowOrigin(response) {
  return response.headers.get('access-control-allow-origin') ?? 'fehlt';
}

async function checkForecast() {
  const url = buildUrl(FORECAST_BASE_URL, {
    latitude: LATITUDE,
    longitude: LONGITUDE,
    timezone: 'auto',
    timeformat: 'unixtime',
    models: 'icon_seamless',
    forecast_days: '10',
    forecast_hours: '120',
    forecast_minutely_15: '8',
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    hourly:
      'temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,rain,showers,snowfall,weather_code,pressure_msl,cloud_cover,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index,is_day',
    minutely_15: 'precipitation,weather_code',
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,sunrise,sunset,daylight_duration,sunshine_duration,uv_index_max,precipitation_sum,rain_sum,showers_sum,snowfall_sum,precipitation_hours,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant',
  });
  const { data } = await fetchJson(url);
  assert(
    typeof data.timezone === 'string' && data.timezone.length > 0,
    'timezone fehlt oder ist keine Zeichenkette',
  );
  assert(
    Array.isArray(data.hourly?.time) && data.hourly.time.length === 120,
    `hourly.time Länge erwartet 120, erhalten ${data.hourly?.time?.length ?? 'kein Array'}`,
  );
  assert(
    Array.isArray(data.minutely_15?.time) && data.minutely_15.time.length === 8,
    `minutely_15.time Länge erwartet 8, erhalten ${data.minutely_15?.time?.length ?? 'kein Array'}`,
  );
  assert(
    Array.isArray(data.daily?.time) && data.daily.time.length === 10,
    `daily.time Länge erwartet 10, erhalten ${data.daily?.time?.length ?? 'kein Array'}`,
  );
  assert(data.current?.time !== undefined, 'current.time fehlt');
  assert(
    typeof data.current?.temperature_2m === 'number' &&
      Number.isFinite(data.current.temperature_2m),
    'aktuelle Temperatur (current.temperature_2m) ist keine endliche Zahl',
  );
  assert(
    typeof data.hourly.time[0] === 'number',
    'hourly.time[0] ist keine Zahl (timeformat=unixtime erwartet)',
  );
  return (
    `timezone=${data.timezone}, hourly=120, minutely_15=8, daily=10, ` +
    `current.temperature_2m=${data.current.temperature_2m}`
  );
}

async function checkEnsemble() {
  const url = buildUrl(ENSEMBLE_BASE_URL, {
    latitude: LATITUDE,
    longitude: LONGITUDE,
    timezone: 'auto',
    timeformat: 'unixtime',
    models: 'ecmwf_ifs025',
    forecast_days: '10',
    hourly: 'temperature_2m,precipitation,wind_gusts_10m',
  });
  const { data } = await fetchJson(url);
  assert(!data.error, `unerwartete Fehlerstruktur: ${JSON.stringify(data.error)}`);
  const hourly = data.hourly ?? {};
  assert(
    Array.isArray(hourly.time) && hourly.time.length === 240,
    `hourly.time Länge erwartet 240, erhalten ${hourly.time?.length ?? 'kein Array'}`,
  );
  const temperatureSeries = Object.keys(hourly).filter((key) =>
    /^temperature_2m(_member\d+)?$/.test(key),
  );
  assert(
    temperatureSeries.length >= 2,
    `Temperaturreihen erwartet >= 2, erhalten ${temperatureSeries.length}`,
  );
  return (
    `Temperaturreihen: ${temperatureSeries.length} (erwartet 51, mindestens 2), ` +
    'hourly.time=240'
  );
}

async function checkGeocoding() {
  const url = buildUrl(GEOCODING_BASE_URL, {
    name: 'Berlin',
    count: '8',
    language: 'de',
    format: 'json',
  });
  const { data } = await fetchJson(url);
  assert(
    Array.isArray(data.results) && data.results.length > 0,
    'results ist leer oder kein Array',
  );
  const first = data.results[0];
  assert(
    typeof first?.latitude === 'number' && typeof first?.longitude === 'number',
    'erster Treffer hat keine numerischen latitude/longitude',
  );
  return `Treffer: ${data.results.length}, erster: ${first.name ?? '?'} (${first.latitude}, ${first.longitude})`;
}

async function checkAirQuality() {
  const url = buildUrl(AIR_QUALITY_BASE_URL, {
    latitude: LATITUDE,
    longitude: LONGITUDE,
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '2',
    current:
      'european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone',
  });
  const { data } = await fetchJson(url);
  assert(data.current?.time !== undefined, 'current.time fehlt');
  return `current.time=${data.current.time}`;
}

async function checkPollen() {
  const url = buildUrl(AIR_QUALITY_BASE_URL, {
    latitude: LATITUDE,
    longitude: LONGITUDE,
    timezone: 'auto',
    timeformat: 'unixtime',
    forecast_days: '2',
    current: 'alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen',
  });
  const { data } = await fetchJson(url);
  assert(data.current !== null && typeof data.current === 'object', 'current fehlt');
  return 'current vorhanden (Werte dürfen null sein)';
}

async function checkDwdWfs() {
  const url = buildUrl(DWD_WFS_URL, {
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: 'dwd:Warnungen_Gemeinden_vereinigt',
    outputFormat: 'application/json',
    CQL_FILTER: `INTERSECTS(THE_GEOM,POINT(${LONGITUDE} ${LATITUDE}))`,
  });
  const { data, response } = await fetchJson(url);
  assert(
    data.type === 'FeatureCollection',
    `type erwartet "FeatureCollection", erhalten "${data.type}"`,
  );
  assert(Array.isArray(data.features), 'features ist kein Array');
  return `features: ${data.features.length}, Access-Control-Allow-Origin: ${accessControlAllowOrigin(response)}`;
}

async function checkDwdWmsGetMap() {
  const url = buildUrl(DWD_WMS_URL, {
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: 'dwd:Icon-eu_reg00625_fd_sl_QFF',
    styles: 'icon-eu_reg00625_fd_sl_qff_isolines',
    format: 'image/png',
    transparent: 'true',
    srs: 'EPSG:3857',
    bbox: '1113194.91,6072152.09,6679169.45,11801006.71',
    width: '512',
    height: '512',
  });
  const response = await fetchResponse(url);
  const contentType = response.headers.get('content-type') ?? '';
  assert(
    contentType.startsWith('image/png'),
    `content-type erwartet image/png*, erhalten "${contentType}"`,
  );
  const bytes = (await response.arrayBuffer()).byteLength;
  return `content-type=${contentType}, ${bytes} Bytes, Access-Control-Allow-Origin: ${accessControlAllowOrigin(response)}`;
}

async function checkDwdWmsGetCapabilities() {
  const url = buildUrl(DWD_WMS_URL, {
    service: 'WMS',
    version: '1.1.1',
    request: 'GetCapabilities',
  });
  const response = await fetchResponse(url);
  const body = await response.text();
  const found =
    body.includes('Warnungen_Gemeinden_vereinigt') || body.includes('Icon-eu_reg00625_fd_sl_QFF');
  assert(found, 'weder "Warnungen_Gemeinden_vereinigt" noch "Icon-eu_reg00625_fd_sl_QFF" im Body');
  return 'Layer in Capabilities vorhanden';
}

async function checkOpenFreeMap() {
  const { data } = await fetchJson(MAP_STYLE_URL);
  assert(data.version !== undefined, 'version fehlt');
  assert(Array.isArray(data.layers), 'layers ist kein Array');
  return `version=${data.version}, layers=${data.layers.length}`;
}

async function runCheck(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
  } catch (error) {
    results.push({
      name,
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
}

console.log(`API-Smoke-Test (Live) — Berlin (${LATITUDE}, ${LONGITUDE})`);

await runCheck('Forecast (Open-Meteo)', checkForecast);
await runCheck('Ensemble ecmwf_ifs025 (Open-Meteo)', checkEnsemble);
await runCheck('Geocoding „Berlin“ (Open-Meteo)', checkGeocoding);
await runCheck('Air Quality (Open-Meteo)', checkAirQuality);
await runCheck('Pollen (Open-Meteo)', checkPollen);
await runCheck('DWD WFS Warnungen', checkDwdWfs);
await runCheck('DWD WMS GetMap', checkDwdWmsGetMap);
await runCheck('DWD WMS GetCapabilities', checkDwdWmsGetCapabilities);
await runCheck('OpenFreeMap Style (positron)', checkOpenFreeMap);

const nameWidth = Math.max(...results.map((result) => result.name.length));
for (const result of results) {
  const status = (result.ok ? 'OK' : 'FEHLER').padEnd(6);
  const coloredStatus = result.ok
    ? `${COLOR_OK}${status}${COLOR_RESET}`
    : `${COLOR_FAIL}${status}${COLOR_RESET}`;
  console.log(`${coloredStatus}  ${result.name.padEnd(nameWidth)}  ${result.detail}`);
}

const passed = results.filter((result) => result.ok).length;
console.log(`\n${passed}/${results.length} Prüfungen bestanden.`);
if (passed !== results.length) {
  process.exitCode = 1;
}

console.log(
  '\nHinweis (CORS): In Node werden Access-Control-Allow-Origin-Header nur ausgelesen\n' +
    'und ausgegeben, nicht geprüft. Bitte CORS zusätzlich im Browser\n' +
    '(DevTools/Playwright) bestätigen.',
);

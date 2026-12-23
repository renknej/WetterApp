import { filterRelevantAlerts, parseDwdAlert, type WeatherAlert } from '../domain/alerts';
import type { DwdWarningsResult } from '../domain/types';
import { buildDwdWfsUrl, formatCoordinate } from './endpoints';
import { fetchJson } from './http';
import { isInGermany } from './regions';
import { dwdWarningsResponseSchema } from './schemas';

/**
 * Amtliche DWD-Warnungen (WFS 2.0 `GetFeature` auf
 * `dwd:Warnungen_Gemeinden_vereinigt`, Timeout 15 s). Außerhalb
 * Deutschlands wird ohne Netzabruf `{ applicable: false, alerts: [] }`
 * zurückgegeben.
 */
export async function fetchDwdWarnings(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<DwdWarningsResult> {
  if (!isInGermany(latitude, longitude)) {
    return { applicable: false, alerts: [] };
  }

  const url = buildDwdWfsUrl({
    typeNames: 'dwd:Warnungen_Gemeinden_vereinigt',
    cqlFilter: `INTERSECTS(THE_GEOM,POINT(${formatCoordinate(longitude)} ${formatCoordinate(latitude)}))`,
  });
  const response = await fetchJson(url, dwdWarningsResponseSchema, {
    signal,
    timeoutMs: 15_000,
  });

  const nowSec = Math.floor(Date.now() / 1000);
  const alerts: WeatherAlert[] = [];
  for (const feature of response.features) {
    const alert = parseDwdAlert(feature.properties, nowSec);
    if (alert !== null) {
      alerts.push(alert);
    }
  }
  return { applicable: true, alerts: filterRelevantAlerts(alerts, nowSec) };
}

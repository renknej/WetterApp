import { buildEnsembleUrl } from './endpoints';
import { fetchJson } from './http';
import { ensembleResponseSchema, type EnsembleResponse } from './schemas';

export interface EnsembleData {
  timezone: string;
  utcOffsetSeconds: number;
  /** Epoch-Sekunden. */
  time: number[];
  members: {
    temperature_2m: (number | null)[][];
    precipitation: (number | null)[][];
    wind_gusts_10m: (number | null)[][];
  };
}

/** Ensemble-Modell (ECMWF IFS 0,25°), explizit statt implizit über den Builder. */
export const ENSEMBLE_MODEL = 'ecmwf_ifs025';

const VARIABLES = ['temperature_2m', 'precipitation', 'wind_gusts_10m'] as const;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sammelt alle Reihen einer Variable dynamisch: exakt `<variable>` (gilt als
 * erstes Mitglied) sowie `<variable>_memberNN`. Die Mitgliederzahl wird nie
 * hartkodiert; Reihen werden numerisch nach Mitgliednummer sortiert.
 */
function collectMembers(hourly: EnsembleResponse['hourly'], variable: string): (number | null)[][] {
  const pattern = new RegExp(`^${escapeRegExp(variable)}_member(\\d+)$`);
  const memberKeys = Object.keys(hourly)
    .map((key) => ({ key, match: pattern.exec(key) }))
    .filter((entry): entry is { key: string; match: RegExpExecArray } => entry.match !== null)
    .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));

  const series: (number | null)[][] = [];
  if (Object.hasOwn(hourly, variable)) {
    series.push([...(hourly[variable] ?? [])]);
  }
  for (const { key } of memberKeys) {
    series.push([...(hourly[key] ?? [])]);
  }
  return series;
}

/**
 * Lädt Ensemble-Daten (ECMWF IFS 0,25°, Timeout 25 s) und normalisiert sie
 * in `EnsembleData` mit `time` und je Variable den dynamisch gesammelten
 * Mitgliedsreihen.
 */
export async function fetchEnsemble(
  latitude: number,
  longitude: number,
  signal?: AbortSignal,
): Promise<EnsembleData> {
  const response = await fetchJson(
    buildEnsembleUrl(latitude, longitude, ENSEMBLE_MODEL),
    ensembleResponseSchema,
    {
      signal,
      timeoutMs: 25_000,
    },
  );
  return {
    timezone: response.timezone,
    utcOffsetSeconds: response.utc_offset_seconds,
    time: (response.hourly.time ?? []).filter((value): value is number => value !== null),
    members: {
      temperature_2m: collectMembers(response.hourly, VARIABLES[0]),
      precipitation: collectMembers(response.hourly, VARIABLES[1]),
      wind_gusts_10m: collectMembers(response.hourly, VARIABLES[2]),
    },
  };
}

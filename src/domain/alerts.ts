/**
 * Amtliche Wetterwarnungen des DWD (WFS `dwd:Warnungen_Gemeinden_vereinigt`).
 *
 * Zeitpunkte werden als Epoch-Sekunden (UTC) gespeichert. Die Rohdaten
 * (`raw`) werden unverändert übernommen, damit spätere Schritte auf
 * zusätzliche Properties (z. B. `EC_II`, `EC_GROUP`) zugreifen können.
 */

export type AlertSeverity = 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';

export type AlertState = 'active' | 'prepare' | 'expired';

export interface WeatherAlert {
  id: string;
  event: string;
  headline: string;
  description: string;
  instruction: string;
  severity: AlertSeverity;
  urgency?: string;
  responseType?: string;
  /** Epoch-Sekunden; `null`, wenn kein Beginn bekannt ist. */
  onset: number | null;
  /** Epoch-Sekunden; `null`, wenn kein Ende bekannt ist. */
  expires: number | null;
  state: AlertState;
  severityRank: number;
  raw?: Record<string, unknown>;
}

/**
 * Wandelt einen Zeitwert in Epoch-Sekunden um.
 * Akzeptiert ISO-Strings (über `Date.parse` / 1000) und Zahlen
 * (Epoch-Sekunden). Alles andere ergibt `null`.
 */
export function parseTimestamp(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return null;
    }
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) {
      return parsed / 1000;
    }
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : null;
  }
  return null;
}

const SEVERITY_BY_LOWER_CASE: Record<string, AlertSeverity> = {
  extreme: 'Extreme',
  severe: 'Severe',
  moderate: 'Moderate',
  minor: 'Minor',
};

const SEVERITY_RANK: Record<AlertSeverity, number> = {
  Extreme: 4,
  Severe: 3,
  Moderate: 2,
  Minor: 1,
  Unknown: 0,
};

function parseSeverity(value: unknown): AlertSeverity {
  if (typeof value !== 'string') {
    return 'Unknown';
  }
  return SEVERITY_BY_LOWER_CASE[value.trim().toLowerCase()] ?? 'Unknown';
}

function toText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || value === undefined) {
    return '';
  }
  return String(value);
}

function toOptionalText(value: unknown): string | undefined {
  if (typeof value !== 'string' || value === '') {
    return undefined;
  }
  return value;
}

function determineState(
  onset: number | null,
  expires: number | null,
  responseType: string | undefined,
  nowSec: number,
): AlertState {
  if (expires !== null && expires <= nowSec) {
    return 'expired';
  }
  if (responseType?.toLowerCase() === 'prepare') {
    return 'prepare';
  }
  if (onset === null || onset <= nowSec) {
    return 'active';
  }
  return 'prepare';
}

/**
 * Parst die `properties` eines DWD-WFS-Features in ein `WeatherAlert`.
 * Fehlende oder unbekannte Felder führen nicht zu Ausnahmen; fehlende
 * Texte werden als leerer String normalisiert.
 * Gibt `null` zurück, wenn `properties` kein Objekt ist.
 */
export function parseDwdAlert(properties: unknown, nowSec: number): WeatherAlert | null {
  if (properties === null || typeof properties !== 'object' || Array.isArray(properties)) {
    return null;
  }
  const props = properties as Record<string, unknown>;

  const severity = parseSeverity(props.SEVERITY);
  const onset = parseTimestamp(props.ONSET);
  const expires = parseTimestamp(props.EXPIRES);
  const urgency = toOptionalText(props.URGENCY);
  const responseType = toOptionalText(props.RESPONSETYPE);
  const event = toText(props.EVENT);

  const identifier = toText(props.IDENTIFIER);
  const id = identifier !== '' ? identifier : `${event}-${onset ?? ''}-${expires ?? ''}`;

  return {
    id,
    event,
    headline: toText(props.HEADLINE),
    description: toText(props.DESCRIPTION),
    instruction: toText(props.INSTRUCTION),
    severity,
    ...(urgency !== undefined ? { urgency } : {}),
    ...(responseType !== undefined ? { responseType } : {}),
    onset,
    expires,
    state: determineState(onset, expires, responseType, nowSec),
    severityRank: SEVERITY_RANK[severity],
    raw: { ...props },
  };
}

/**
 * Parst eine Liste von GeoJSON-Features (oder Roh-`properties`-Objekten)
 * in `WeatherAlert`s. Features ohne gültige Properties werden übersprungen.
 */
export function parseDwdAlerts(features: readonly unknown[], nowSec: number): WeatherAlert[] {
  if (!Array.isArray(features)) {
    return [];
  }
  const alerts: WeatherAlert[] = [];
  for (const feature of features) {
    const properties =
      feature !== null && typeof feature === 'object' && 'properties' in feature
        ? (feature as Record<string, unknown>).properties
        : feature;
    const alert = parseDwdAlert(properties, nowSec);
    if (alert !== null) {
      alerts.push(alert);
    }
  }
  return alerts;
}

/**
 * Entfernt abgelaufene Warnungen und sortiert die übrigen absteigend nach
 * `severityRank` und aufsteigend nach `onset` (fehlende Werte zuletzt).
 * Die Eingabeliste wird nicht verändert.
 */
export function filterRelevantAlerts(
  alerts: readonly WeatherAlert[],
  nowSec: number,
): WeatherAlert[] {
  return [...alerts]
    .filter(
      (alert) => alert.state !== 'expired' && !(alert.expires !== null && alert.expires <= nowSec),
    )
    .sort((a, b) => {
      if (b.severityRank !== a.severityRank) {
        return b.severityRank - a.severityRank;
      }
      if (a.onset === null && b.onset === null) {
        return 0;
      }
      if (a.onset === null) {
        return 1;
      }
      if (b.onset === null) {
        return -1;
      }
      return a.onset - b.onset;
    });
}

/** Deutscher Anzeige-Name einer Warnschwere. */
export function severityLabelDe(severity: string): string {
  switch (severity) {
    case 'Extreme':
      return 'Extrem';
    case 'Severe':
      return 'Schwer';
    case 'Moderate':
      return 'Mäßig';
    case 'Minor':
      return 'Gering';
    default:
      return 'Unbekannt';
  }
}

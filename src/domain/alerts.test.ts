import { describe, expect, it } from 'vitest';
import {
  filterRelevantAlerts,
  parseDwdAlert,
  parseDwdAlerts,
  parseTimestamp,
  severityLabelDe,
} from './alerts';
import type { WeatherAlert } from './alerts';

const NOW_SEC = Date.parse('2026-12-23T12:00:00Z') / 1000;
const ONSET_ISO = '2026-12-23T08:00:00Z';
const EXPIRES_ISO = '2026-12-23T20:00:00Z';

function dwdAlert(overrides: Record<string, unknown> = {}): WeatherAlert {
  const alert = parseDwdAlert(
    {
      IDENTIFIER: 'DWD-1',
      EVENT: 'Starkregen',
      SEVERITY: 'Severe',
      URGENCY: 'Immediate',
      RESPONSETYPE: 'Alert',
      ONSET: ONSET_ISO,
      EXPIRES: EXPIRES_ISO,
      HEADLINE: 'Starkregen möglich',
      DESCRIPTION: 'Detaillierte Beschreibung.',
      INSTRUCTION: 'Vorsicht walten lassen.',
      EC_II: 'EC_II',
      EC_GROUP: 'EC_GROUP',
      ...overrides,
    },
    NOW_SEC,
  );
  if (alert === null) {
    throw new Error('parseDwdAlert returned null for valid fixture');
  }
  return alert;
}

describe('parseTimestamp', () => {
  it('parst ISO-Zeiten über Date.parse / 1000', () => {
    expect(parseTimestamp('2026-12-23T08:00:00Z')).toBe(Date.parse('2026-12-23T08:00:00Z') / 1000);
  });

  it('übernimmt Epoch-Sekunden als Zahl unverändert', () => {
    expect(parseTimestamp(NOW_SEC)).toBe(NOW_SEC);
  });

  it('gibt bei ungültigen Werten null zurück', () => {
    expect(parseTimestamp(null)).toBeNull();
    expect(parseTimestamp(undefined)).toBeNull();
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp('keine Zeit')).toBeNull();
    expect(parseTimestamp(Number.NaN)).toBeNull();
    expect(parseTimestamp(true)).toBeNull();
    expect(parseTimestamp({})).toBeNull();
  });
});

describe('parseDwdAlert', () => {
  it('parst eine aktive Warnung mit ISO-Zeiten', () => {
    const alert = dwdAlert();
    expect(alert).toMatchObject({
      id: 'DWD-1',
      event: 'Starkregen',
      headline: 'Starkregen möglich',
      description: 'Detaillierte Beschreibung.',
      instruction: 'Vorsicht walten lassen.',
      severity: 'Severe',
      urgency: 'Immediate',
      responseType: 'Alert',
      onset: Date.parse(ONSET_ISO) / 1000,
      expires: Date.parse(EXPIRES_ISO) / 1000,
      state: 'active',
      severityRank: 3,
    });
    expect(alert.raw?.EC_II).toBe('EC_II');
  });

  it('akzeptiert Epoch-Sekunden für ONSET/EXPIRES', () => {
    const alert = dwdAlert({
      ONSET: Date.parse(ONSET_ISO) / 1000,
      EXPIRES: Date.parse(EXPIRES_ISO) / 1000,
    });
    expect(alert.onset).toBe(Date.parse(ONSET_ISO) / 1000);
    expect(alert.expires).toBe(Date.parse(EXPIRES_ISO) / 1000);
    expect(alert.state).toBe('active');
  });

  it('markiert Warnungen mit zukünftigem ONSET als prepare', () => {
    const alert = dwdAlert({ ONSET: '2026-12-23T18:00:00Z' });
    expect(alert.state).toBe('prepare');
  });

  it('markiert RESPONSETYPE Prepare als prepare, auch bei laufendem Fenster', () => {
    const alert = dwdAlert({ RESPONSETYPE: 'Prepare' });
    expect(alert.state).toBe('prepare');
  });

  it('markiert abgelaufene Warnungen als expired (Grenze: EXPIRES == now)', () => {
    expect(dwdAlert({ EXPIRES: '2026-12-23T12:00:00Z' }).state).toBe('expired');
    expect(dwdAlert({ EXPIRES: '2026-12-23T11:00:00Z' }).state).toBe('expired');
  });

  it('expired hat Vorrang vor Prepare', () => {
    const alert = dwdAlert({ RESPONSETYPE: 'Prepare', EXPIRES: '2026-12-23T11:00:00Z' });
    expect(alert.state).toBe('expired');
  });

  it('erkennt fehlenden ONSET als active', () => {
    const alert = dwdAlert({ ONSET: undefined });
    expect(alert.onset).toBeNull();
    expect(alert.state).toBe('active');
  });

  it('normalisiert fehlende Felder ohne Ausnahme', () => {
    const alert = parseDwdAlert({}, NOW_SEC);
    expect(alert).toMatchObject({
      event: '',
      headline: '',
      description: '',
      instruction: '',
      severity: 'Unknown',
      onset: null,
      expires: null,
      state: 'active',
      severityRank: 0,
    });
    expect(alert?.urgency).toBeUndefined();
    expect(alert?.responseType).toBeUndefined();
  });

  it('setzt unbekannte Schwere auf Unknown mit Rang 0', () => {
    const alert = dwdAlert({ SEVERITY: 'Unbekannt' });
    expect(alert.severity).toBe('Unknown');
    expect(alert.severityRank).toBe(0);
  });

  it('ordnet alle Schweregrade richtig ein', () => {
    expect(dwdAlert({ SEVERITY: 'Extreme' }).severityRank).toBe(4);
    expect(dwdAlert({ SEVERITY: 'Severe' }).severityRank).toBe(3);
    expect(dwdAlert({ SEVERITY: 'Moderate' }).severityRank).toBe(2);
    expect(dwdAlert({ SEVERITY: 'Minor' }).severityRank).toBe(1);
  });

  it('gibt bei nicht-objektiven properties null zurück', () => {
    expect(parseDwdAlert(null, NOW_SEC)).toBeNull();
    expect(parseDwdAlert('Warnung', NOW_SEC)).toBeNull();
  });
});

describe('parseDwdAlerts', () => {
  it('parst Features und überspringt ungültige', () => {
    const alerts = parseDwdAlerts(
      [
        { properties: { IDENTIFIER: 'A', EVENT: 'Wind', SEVERITY: 'Moderate' } },
        { properties: null },
        null,
        { IDENTIFIER: 'B', EVENT: 'Schnee' },
      ],
      NOW_SEC,
    );
    expect(alerts.map((a) => a.id)).toEqual(['A', 'B']);
  });
});

describe('filterRelevantAlerts', () => {
  it('entfernt abgelaufene Warnungen und sortiert nach Schwere, dann ONSET', () => {
    const alerts = [
      dwdAlert({ IDENTIFIER: 'minor-spaet', SEVERITY: 'Minor', ONSET: '2026-12-23T10:00:00Z' }),
      dwdAlert({ IDENTIFIER: 'extreme', SEVERITY: 'Extreme', ONSET: '2026-12-23T11:00:00Z' }),
      dwdAlert({ IDENTIFIER: 'abgelaufen', SEVERITY: 'Extreme', EXPIRES: '2026-12-23T11:00:00Z' }),
      dwdAlert({ IDENTIFIER: 'minor-frueh', SEVERITY: 'Minor', ONSET: '2026-12-23T08:00:00Z' }),
      dwdAlert({ IDENTIFIER: 'minor-ohne-onset', SEVERITY: 'Minor', ONSET: undefined }),
    ];
    const result = filterRelevantAlerts(alerts, NOW_SEC);
    expect(result.map((a) => a.id)).toEqual([
      'extreme',
      'minor-frueh',
      'minor-spaet',
      'minor-ohne-onset',
    ]);
    // Eingabeliste bleibt unverändert.
    expect(alerts).toHaveLength(5);
  });

  it('entfernt auch Warnungen, deren expires abgelaufen ist, obwohl state aktiv ist', () => {
    const alert = dwdAlert({ IDENTIFIER: 'stale' });
    alert.state = 'active';
    alert.expires = NOW_SEC - 1;
    expect(filterRelevantAlerts([alert], NOW_SEC)).toEqual([]);
  });
});

describe('severityLabelDe', () => {
  it('liefert deutsche Bezeichnungen', () => {
    expect(severityLabelDe('Extreme')).toBe('Extrem');
    expect(severityLabelDe('Severe')).toBe('Schwer');
    expect(severityLabelDe('Moderate')).toBe('Mäßig');
    expect(severityLabelDe('Minor')).toBe('Gering');
    expect(severityLabelDe('Unknown')).toBe('Unbekannt');
    expect(severityLabelDe('irgendwas')).toBe('Unbekannt');
  });
});

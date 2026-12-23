import { useDwdWarnings } from '../../api/queries';
import { isInGermany } from '../../api/regions';
import { severityLabelDe } from '../../domain/alerts';
import type { Place } from '../../domain/types';
import { formatDateTime } from '../../domain/time';
import type { AppSettings } from '../settings/settingsStore';
import './weather.css';

export interface AlertsSectionProps {
  place: Pick<Place, 'id' | 'latitude' | 'longitude'> & { timezone?: string };
  settings: AppSettings;
}

const SEVERITY_CLASS: Record<string, string> = {
  Extreme: 'severity-extreme',
  Severe: 'severity-severe',
  Moderate: 'severity-moderate',
  Minor: 'severity-minor',
  Unknown: 'severity-unknown',
};

const DWD_OPEN_DATA_URL = 'https://www.dwd.de/DE/leistungen/opendata/opendata_node.html';

function validityText(
  onset: number | null,
  expires: number | null,
  timezone: string,
  hour12: boolean,
): string | null {
  if (onset === null && expires === null) return null;
  if (onset !== null && expires !== null) {
    return `Gültig von ${formatDateTime(onset, timezone, hour12)} bis ${formatDateTime(expires, timezone, hour12)}`;
  }
  if (onset !== null) {
    return `Gültig ab ${formatDateTime(onset, timezone, hour12)}`;
  }
  return `Gültig bis ${formatDateTime(expires as number, timezone, hour12)}`;
}

export function AlertsSection({ place, settings }: AlertsSectionProps) {
  const inGermany = isInGermany(place.latitude, place.longitude);
  const warningsQuery = useDwdWarnings(place, { enabled: inGermany });
  const timezone = place.timezone ?? 'Europe/Berlin';
  const hour12 = settings.hour12;
  const alerts = warningsQuery.data?.alerts ?? [];

  return (
    <section className="section alerts" aria-labelledby="alerts-heading">
      <h2 id="alerts-heading">Amtliche Warnungen</h2>

      {!inGermany ? (
        <p>Amtliche DWD-Warnungen sind nur für Deutschland verfügbar.</p>
      ) : warningsQuery.isPending && !warningsQuery.data ? (
        <p role="status" aria-live="polite">
          Warnungen werden geladen …
        </p>
      ) : warningsQuery.isError && !warningsQuery.data ? (
        <div aria-live="polite">
          <p>Warnungen konnten nicht geladen werden.</p>
          <button type="button" onClick={() => void warningsQuery.refetch()}>
            Erneut versuchen
          </button>
        </div>
      ) : alerts.length === 0 ? (
        <p>Derzeit keine amtlichen Warnungen.</p>
      ) : (
        <>
          <ul className="alerts__list">
            {alerts.map((alert) => {
              const severityClass = SEVERITY_CLASS[alert.severity] ?? 'severity-unknown';
              const validity = validityText(alert.onset, alert.expires, timezone, hour12);
              return (
                <li key={alert.id} className={`alerts__item ${severityClass}`}>
                  <h3>{alert.event}</h3>
                  {alert.headline ? <p>{alert.headline}</p> : null}
                  <p className="alerts__meta">
                    <span
                      aria-hidden="true"
                      className={`severity-marker severity-marker--${alert.severity.toLowerCase()}`}
                    />
                    <span>Schweregrad: {severityLabelDe(alert.severity)}</span>
                  </p>
                  {alert.state === 'prepare' ? (
                    <p className="alerts__prepare">Vorabinformation</p>
                  ) : null}
                  {validity ? <p>{validity}</p> : null}
                  {alert.description ? (
                    alert.description.length > 280 ? (
                      <details>
                        <summary>Beschreibung</summary>
                        <p style={{ whiteSpace: 'pre-line' }}>{alert.description}</p>
                      </details>
                    ) : (
                      <p className="alerts__instruction">{alert.description}</p>
                    )
                  ) : null}
                  {alert.instruction ? (
                    <details>
                      <summary>Handlungsempfehlung</summary>
                      <p className="alerts__instruction">{alert.instruction}</p>
                    </details>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {warningsQuery.isError ? (
            <div aria-live="polite">
              <p>Die Warnungen konnten nicht aktualisiert werden.</p>
              <button type="button" onClick={() => void warningsQuery.refetch()}>
                Erneut versuchen
              </button>
            </div>
          ) : null}
        </>
      )}

      {inGermany ? (
        <p>
          Quelle:{' '}
          <a href={DWD_OPEN_DATA_URL} target="_blank" rel="noopener noreferrer">
            Deutscher Wetterdienst (DWD), CC BY 4.0
          </a>
        </p>
      ) : null}
    </section>
  );
}

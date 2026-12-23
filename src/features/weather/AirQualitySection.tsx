import { useAirQuality, usePollen } from '../../api/queries';
import { europeanAqiCategory, pollenLevel } from '../../api/airQuality';
import type { Place } from '../../domain/types';
import { formatNumber } from '../../domain/units';
import type { AppSettings } from '../settings/settingsStore';
import './weather.css';

export interface AirQualitySectionProps {
  place: Pick<Place, 'id' | 'latitude' | 'longitude'>;
  settings: AppSettings;
}

interface PollutantDefinition {
  key: 'pm2_5' | 'pm10' | 'ozone' | 'nitrogen_dioxide' | 'sulphur_dioxide' | 'carbon_monoxide';
  label: string;
  /** Referenzwert in µg/m³ für die Länge des Graustufenbalkens. */
  reference: number;
}

const POLLUTANTS: PollutantDefinition[] = [
  { key: 'pm2_5', label: 'PM2,5', reference: 25 },
  { key: 'pm10', label: 'PM10', reference: 50 },
  { key: 'ozone', label: 'Ozon', reference: 100 },
  { key: 'nitrogen_dioxide', label: 'NO₂', reference: 40 },
  { key: 'sulphur_dioxide', label: 'SO₂', reference: 40 },
  { key: 'carbon_monoxide', label: 'CO', reference: 1000 },
];

interface PollenDefinition {
  key:
    | 'alder_pollen'
    | 'birch_pollen'
    | 'grass_pollen'
    | 'mugwort_pollen'
    | 'olive_pollen'
    | 'ragweed_pollen';
  label: string;
}

const POLLEN_TYPES: PollenDefinition[] = [
  { key: 'alder_pollen', label: 'Erle' },
  { key: 'birch_pollen', label: 'Birke' },
  { key: 'grass_pollen', label: 'Gräser' },
  { key: 'mugwort_pollen', label: 'Beifuß' },
  { key: 'olive_pollen', label: 'Olive' },
  { key: 'ragweed_pollen', label: 'Ambrosia' },
];

function formatMicrograms(value: number): string {
  return `${formatNumber(value, { maximumFractionDigits: 1 })} µg/m³`;
}

function barWidthPercent(value: number | null | undefined, reference: number): number {
  if (value === null || value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, (value / reference) * 100));
}

export function AirQualitySection({ place }: AirQualitySectionProps) {
  const airQuery = useAirQuality(place);
  const pollenQuery = usePollen(place);
  const data = airQuery.data;
  const pollenData = pollenQuery.data;

  return (
    <section className="section air-quality" aria-labelledby="air-quality-heading">
      <h2 id="air-quality-heading">Luftqualität</h2>

      {airQuery.isPending && !data ? (
        <p role="status" aria-live="polite">
          Luftqualität wird geladen …
        </p>
      ) : airQuery.isError && !data ? (
        <div aria-live="polite">
          <p>Luftqualität konnte nicht geladen werden.</p>
          <button type="button" onClick={() => void airQuery.refetch()}>
            Erneut versuchen
          </button>
        </div>
      ) : !data ? (
        <p>Keine Luftqualitätsdaten verfügbar.</p>
      ) : (
        <>
          <div>
            <p className="air-quality__aqi-value">
              {data.european_aqi === null || !Number.isFinite(data.european_aqi)
                ? '–'
                : formatNumber(data.european_aqi, { maximumFractionDigits: 0 })}
            </p>
            <p className="air-quality__aqi-category">{europeanAqiCategory(data.european_aqi)}</p>
            <p>Europäischer Luftqualitätsindex (CAMS)</p>
          </div>

          <ul className="air-quality__pollutants">
            {POLLUTANTS.map((pollutant) => {
              const value = data[pollutant.key];
              const hasValue = value !== null && value !== undefined && Number.isFinite(value);
              return (
                <li key={pollutant.key} className="air-quality__pollutant">
                  <div className="air-quality__pollutant-header">
                    <span>{pollutant.label}</span>
                    <span>{hasValue ? formatMicrograms(value) : 'keine Angabe'}</span>
                  </div>
                  <div
                    className="air-quality__bar-track"
                    role="img"
                    aria-label={
                      hasValue
                        ? `${pollutant.label}: ${formatMicrograms(value)}`
                        : `${pollutant.label}: keine Angabe`
                    }
                  >
                    {hasValue ? (
                      <div
                        className="air-quality__bar-fill"
                        style={{ width: `${barWidthPercent(value, pollutant.reference)}%` }}
                      />
                    ) : (
                      <div className="air-quality__bar-fill--empty" style={{ width: '100%' }} />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="air-quality__note">
            Die Balken zeigen die Schadstoffe relativ zu den Referenzwerten (PM2,5: 25, PM10: 50,
            Ozon: 100, NO₂: 40, SO₂: 40, CO: 1000 µg/m³).
          </p>

          {data && airQuery.isError ? (
            <div aria-live="polite">
              <p>Die Luftqualitätsdaten konnten nicht aktualisiert werden.</p>
              <button type="button" onClick={() => void airQuery.refetch()}>
                Erneut versuchen
              </button>
            </div>
          ) : null}
        </>
      )}

      {pollenData ? (
        <div className="air-quality__pollen">
          <h3>Pollen</h3>
          <ul className="air-quality__pollen-list">
            {POLLEN_TYPES.map((pollen) => {
              const value = pollenData[pollen.key];
              const level = pollenLevel(value);
              const levelText = level ?? 'keine Angabe';
              const levelClass = level ? `pollen-level--${level}` : 'pollen-level--none';
              const displayValue =
                value === null || value === undefined || !Number.isFinite(value)
                  ? 'keine Angabe'
                  : `${formatNumber(value, { maximumFractionDigits: 1 })} (${levelText})`;
              return (
                <li key={pollen.key}>
                  <span aria-hidden="true" className={`pollen-level ${levelClass}`} />
                  <span>
                    {pollen.label}: {displayValue}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <p className="air-quality__note">
        Quelle: CAMS (Copernicus) über{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">
          Open-Meteo
        </a>{' '}
        – anderes Modell als die Wettervorhersage.
      </p>
    </section>
  );
}

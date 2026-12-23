import { useMemo, useState } from 'react';
import { useEnsemble } from '../../api/queries';
import {
  dailyBands,
  rainProbability,
  type DailyBand,
  type MemberBand,
} from '../../domain/uncertainty';
import type { ForecastData, Place } from '../../domain/types';
import { formatDayLabel, getDayKey } from '../../domain/time';
import { celsiusToFahrenheit, formatNumber, mmToInch } from '../../domain/units';
import type { AppSettings } from '../settings/settingsStore';
import { BottomSheet } from '../../components/BottomSheet';
import { RangeChart, type RangeChartPoint } from './RangeChart';

export type UncertaintyMode = 'temp-max' | 'temp-min' | 'precip-24h';

const MODES: Array<{ id: UncertaintyMode; label: string }> = [
  { id: 'temp-max', label: 'Temperatur max' },
  { id: 'temp-min', label: 'Temperatur min' },
  { id: 'precip-24h', label: 'Niederschlag 24 h' },
];

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const MAX_DAYS = 10;

export interface UncertaintyPanelProps {
  place: Pick<Place, 'id' | 'latitude' | 'longitude'>;
  forecast: ForecastData;
  enabled: boolean;
  settings: AppSettings;
  /** Kurz-Erklärung anzeigen; auf der Wetter-Seite rendert die Seite sie selbst. */
  showExplanation?: boolean;
}

function convertBand(band: MemberBand, convert: (value: number) => number): MemberBand {
  return {
    p10: convert(band.p10),
    p25: convert(band.p25),
    p50: convert(band.p50),
    p75: convert(band.p75),
    p90: convert(band.p90),
    n: band.n,
  };
}

function formatRangeValue(value: number, digits: number): string {
  return formatNumber(value, { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

function UncertaintyExplanation() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Was bedeutet das?
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Unsicherheit kurz erklärt">
        <p>
          Ein Ensemble besteht aus 51 Modellläufen mit leicht variierten Startbedingungen, die vom
          gleichen Wetterausgangspunkt aus rechnen. Die Bänder zeigen, in welchem Bereich die
          meisten Läufe liegen: 25–75 % umfassen die mittlere Hälfte und 10–90 % die meisten Läufe.
          Die Unsicherheit wächst mit dem Vorhersagezeitraum, und die Bänder sind keine Garantie
          dafür, dass der tatsächliche Wert im Band liegt.
        </p>
        <p>
          <a href="#/info/unsicherheit">Ausführlich erklärt</a>
        </p>
      </BottomSheet>
    </>
  );
}

export function UncertaintyPanel({
  place,
  forecast,
  enabled,
  settings,
  showExplanation = true,
}: UncertaintyPanelProps) {
  const [mode, setMode] = useState<UncertaintyMode>('temp-max');
  const [nowMs] = useState(() => Date.now());
  const query = useEnsemble(place, { enabled });
  const { data, isPending, isError, dataUpdatedAt, refetch } = query;

  const computed = useMemo(() => {
    if (!data || data.time.length === 0) return null;
    const timeZone = data.timezone || forecast.timezone;
    const isTemp = mode === 'temp-max' || mode === 'temp-min';
    const series = isTemp ? data.members.temperature_2m : data.members.precipitation;
    if (series.length === 0) return null;
    const bands: DailyBand[] = dailyBands(
      data.time,
      series,
      timeZone,
      mode === 'temp-max' ? 'max' : mode === 'temp-min' ? 'min' : 'sum',
    ).slice(0, MAX_DAYS);
    const rain = mode === 'precip-24h' ? rainProbability(data.time, series, timeZone) : [];
    return { timeZone, seriesLength: series.length, bands, rain };
  }, [data, forecast.timezone, mode]);

  const isStale =
    data !== undefined && dataUpdatedAt > 0 && nowMs - dataUpdatedAt > TWELVE_HOURS_MS;

  if (!enabled || (isPending && !data)) {
    return (
      <div role="status" aria-label="Ensemble wird geladen" style={{ minHeight: 240 }}>
        <p>Ensemble wird geladen …</p>
        {showExplanation ? <UncertaintyExplanation /> : null}
      </div>
    );
  }

  if (isError && !data) {
    return (
      <div>
        <p>Unsicherheit derzeit nicht verfügbar</p>
        <button type="button" onClick={() => void refetch()}>
          Ensemble erneut versuchen
        </button>
        {showExplanation ? <UncertaintyExplanation /> : null}
      </div>
    );
  }

  if (!computed) {
    return (
      <div>
        <h3>Wie sicher ist die Vorhersage?</h3>
        <p>Für diesen Zeitraum liegen keine Ensembledaten vor.</p>
        {showExplanation ? <UncertaintyExplanation /> : null}
      </div>
    );
  }

  const { seriesLength, bands, rain } = computed;
  const hasAnyBand = bands.some((entry) => entry.band !== null);
  const isTemp = mode === 'temp-max' || mode === 'temp-min';
  const tempUnit = settings.temperature === 'f' ? '°F' : '°C';
  const precipUnit = settings.precipitation === 'in' ? 'Zoll' : 'mm';

  const convertValue = (value: number): number => {
    if (mode === 'temp-max' || mode === 'temp-min') {
      return settings.temperature === 'f' ? celsiusToFahrenheit(value) : value;
    }
    return settings.precipitation === 'in' ? mmToInch(value) : value;
  };

  const unit = isTemp ? tempUnit : precipUnit;
  const digits = isTemp ? 0 : settings.precipitation === 'in' ? 2 : 1;

  const labelForDay = (dayKey: string): string => {
    const daily = forecast.daily.find((day) => getDayKey(day.time, forecast.timezone) === dayKey);
    if (daily) {
      return formatDayLabel(daily.time, forecast.timezone, Math.floor(nowMs / 1000));
    }
    return dayKey;
  };

  const deterministicFor = (dayKey: string): number | null => {
    const daily = forecast.daily.find((day) => getDayKey(day.time, forecast.timezone) === dayKey);
    if (!daily) return null;
    const value =
      mode === 'temp-max'
        ? daily.temperatureMaxC
        : mode === 'temp-min'
          ? daily.temperatureMinC
          : daily.precipitationSumMm;
    return value === null ? null : convertValue(value);
  };

  const points: RangeChartPoint[] = bands.map((entry) => ({
    label: labelForDay(entry.day),
    band: entry.band ? convertBand(entry.band, convertValue) : null,
    deterministic: deterministicFor(entry.day),
  }));

  return (
    <div>
      <h3>Wie sicher ist die Vorhersage?</h3>
      {showExplanation ? <UncertaintyExplanation /> : null}
      {isStale ? (
        <p>
          Ensemble-Daten sind älter als 12 Stunden und möglicherweise veraltet. Die Daten sind
          veraltet.
        </p>
      ) : null}
      <fieldset>
        <legend>Unsicherheit anzeigen</legend>
        {MODES.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={mode === option.id}
            onClick={() => setMode(option.id)}
          >
            {option.label}
          </button>
        ))}
      </fieldset>
      {!hasAnyBand ? (
        <p>Für diesen Zeitraum liegen keine Ensembledaten vor.</p>
      ) : (
        <>
          <RangeChart
            points={points}
            unit={unit}
            ariaLabel={`Unsicherheitsbänder: ${
              MODES.find((option) => option.id === mode)?.label ?? ''
            } der nächsten 10 Tage`}
          />
          <p>
            Linie: Ensemble-Median · Gestrichelte Linie: deterministische Prognose · Helles Band:
            10–90 % · Dunkles Band: 25–75 %
          </p>
          <ul>
            {bands.map((entry) => {
              const label = labelForDay(entry.day);
              if (entry.band) {
                const band = convertBand(entry.band, convertValue);
                return (
                  <li key={entry.day}>
                    {label}: 25–75 %: {formatRangeValue(band.p25, digits)}–
                    {formatRangeValue(band.p75, digits)} {unit} · 10–90 %:{' '}
                    {formatRangeValue(band.p10, digits)}–{formatRangeValue(band.p90, digits)} {unit}
                  </li>
                );
              }
              return <li key={entry.day}>{label}: –</li>;
            })}
          </ul>
          {mode === 'precip-24h' ? (
            <ul>
              {rain.map((entry) => {
                if (entry.probability === null) {
                  return <li key={`rain-${entry.day}`}>{labelForDay(entry.day)}: ≥ 1 mm: –</li>;
                }
                return (
                  <li key={`rain-${entry.day}`}>
                    {labelForDay(entry.day)}: ≥ 1 mm: {entry.membersWithEvent} von{' '}
                    {entry.validMembers} ({Math.round(entry.probability * 100)} %)
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}
      <p>
        {seriesLength} Mitglieder des ECMWF-Ensembles; Bänder sind Quantile der Mitglieder, keine
        garantierte Eintrittswahrscheinlichkeit. Unsicherheit wächst mit dem Vorhersagezeitraum.
      </p>
      <p>
        <a href="#/info/unsicherheit">Mehr zur Unsicherheit</a>
      </p>
    </div>
  );
}

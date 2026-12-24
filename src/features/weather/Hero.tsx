import type { RefObject, ReactNode } from 'react';
import type { CurrentWeather, DailyPoint } from '../../domain/types';
import type { TemperatureUnit } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { formatTemperature } from '../../domain/units';
import { describeWeatherCode } from '../../domain/weatherCodes';
import { WeatherGlyph } from '../../components/WeatherGlyph';

export interface HeroProps {
  placeName: string;
  region?: string;
  current: CurrentWeather;
  today?: DailyPoint;
  timezone: string;
  settings: AppSettings;
  /** Wird an die Ortsüberschrift (h1) weitergegeben, z. B. für Fokussteuerung. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Inhalte im Kopfbereich, z. B. Teilen-Button, direkt unter der Ortszeile. */
  headerActions?: ReactNode;
}

const DASH = '—';

// Die fachlichen Typen nutzen camelCase (temperatureC, weatherCode, isDay).
// Für Robustheit werden zusätzlich die Rohfelder der Open-Meteo-Antwort
// (temperature_2m, weather_code, is_day) akzeptiert, falls Aufrufer
// ungeparste Daten übergeben.
type RawCurrent = CurrentWeather & {
  temperature_2m?: number | null;
  apparent_temperature?: number | null;
  weather_code?: number | null;
  is_day?: number | boolean;
};

type RawSettings = AppSettings & {
  units?: { temperature?: TemperatureUnit };
};

function temperatureUnit(settings: AppSettings): TemperatureUnit {
  const raw = settings as RawSettings;
  if (raw.units?.temperature) return raw.units.temperature;
  if (raw.temperature) return raw.temperature;
  return 'c';
}

function pickNumber(
  current: RawCurrent,
  camel: keyof RawCurrent,
  raw: keyof RawCurrent,
): number | null | undefined {
  if (typeof current[camel] === 'number') return current[camel] as number;
  if (typeof current[raw] === 'number') return current[raw] as number;
  return undefined;
}

export function Hero({
  placeName,
  region,
  current,
  today,
  settings,
  headingRef,
  headerActions,
}: HeroProps) {
  const rawCurrent = current as RawCurrent;
  const tempUnit = temperatureUnit(settings);

  const temperature = pickNumber(rawCurrent, 'temperatureC', 'temperature_2m');
  const apparent = pickNumber(rawCurrent, 'apparentTemperatureC', 'apparent_temperature');
  const weatherCodeRaw = pickNumber(rawCurrent, 'weatherCode', 'weather_code');

  const isDay =
    typeof rawCurrent.is_day === 'boolean'
      ? rawCurrent.is_day
      : typeof rawCurrent.is_day === 'number'
        ? rawCurrent.is_day === 1
        : rawCurrent.isDay;

  const description =
    weatherCodeRaw === undefined || weatherCodeRaw === null
      ? null
      : describeWeatherCode(weatherCodeRaw, isDay);

  const high = today?.temperatureMaxC;
  const low = today?.temperatureMinC;

  const gradientClass = heroGradientClass(description?.category ?? 'unknown', isDay);

  return (
    <header
      className={`hero ${isDay ? 'day' : 'night'} ${gradientClass}`}
      data-time={isDay ? 'day' : 'night'}
    >
      <div aria-hidden="true" className="hero__motif" />
      <h1 ref={headingRef} tabIndex={-1}>
        {placeName}
      </h1>
      {region ? <p className="hero__region">{region}</p> : null}
      <p className="hero__temperature" style={{ fontSize: 'var(--text-hero)' }}>
        {temperature === undefined || temperature === null
          ? DASH
          : formatTemperature(temperature, tempUnit)}
      </p>
      <p>
        Gefühlt wie{' '}
        {apparent === undefined || apparent === null ? DASH : formatTemperature(apparent, tempUnit)}
      </p>
      {description ? (
        <p className="hero__condition">{description.label}</p>
      ) : (
        <p className="hero__condition">{DASH}</p>
      )}
      {today && ((high !== null && high !== undefined) || (low !== null && low !== undefined)) ? (
        <p className="hero__range">
          {high !== null && high !== undefined ? (
            <>Hoch {formatTemperature(high, tempUnit)}</>
          ) : null}
          {high !== null && high !== undefined && low !== null && low !== undefined ? ' · ' : null}
          {low !== null && low !== undefined ? (
            <>Tief {formatTemperature(low, tempUnit)}</>
          ) : null}
        </p>
      ) : null}
      {headerActions ? <div className="hero__actions">{headerActions}</div> : null}
      {description ? (
        <span aria-hidden="true" className="hero__glyph">
          <WeatherGlyph category={description.category} isDay={isDay} size={96} decorative />
        </span>
      ) : null}
    </header>
  );
}

/** Verlaufsklasse je Wetterkategorie und Tageszeit (Material-3-Stil). */
function heroGradientClass(category: string, isDay: boolean): string {
  const period = isDay ? 'day' : 'night';
  switch (category) {
    case 'clear':
    case 'partly-cloudy':
      return `hero--clear-${period}`;
    case 'cloudy':
    case 'fog':
    case 'unknown':
      return `hero--cloudy-${period}`;
    case 'drizzle':
    case 'rain':
    case 'freezing-rain':
    case 'showers':
      return `hero--rain-${period}`;
    case 'snow':
      return `hero--snow-${period}`;
    case 'thunderstorm':
      return `hero--thunderstorm-${period}`;
    default:
      return `hero--cloudy-${period}`;
  }
}

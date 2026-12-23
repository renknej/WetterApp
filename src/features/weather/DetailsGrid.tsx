import { useState } from 'react';
import type { CurrentWeather, DailyPoint, HourlyPoint } from '../../domain/types';
import type { TemperatureUnit, WindUnit } from '../../domain/types';
import { getMoonPhase } from '../../domain/astro';
import { pressureTrend, uvCategory } from '../../domain/trends';
import { formatClock, formatDuration } from '../../domain/time';
import {
  formatNumber,
  formatTemperature,
  formatWind,
  windArrowRotation,
  windDirectionLabel,
} from '../../domain/units';
import type { AppSettings } from '../settings/settingsStore';

export interface DetailsGridProps {
  current: CurrentWeather;
  hourly: HourlyPoint[];
  daily: DailyPoint[];
  timezone: string;
  settings: AppSettings;
  nowMs?: number;
}

const DASH = '–';
const TOLERANCE_SECONDS = 45 * 60;

type RawSettings = AppSettings & {
  units?: {
    temperature?: TemperatureUnit;
    wind?: WindUnit;
  };
};

function temperatureUnit(settings: AppSettings): TemperatureUnit {
  const raw = settings as RawSettings;
  if (raw.units?.temperature) return raw.units.temperature;
  if (raw.temperature) return raw.temperature;
  return 'c';
}

function windUnit(settings: AppSettings): WindUnit {
  const raw = settings as RawSettings;
  if (raw.units?.wind) return raw.units.wind;
  if (raw.wind) return raw.wind;
  return 'kmh';
}

function hour12Setting(settings: AppSettings): boolean {
  return settings.hour12 === true;
}

/** Nächster Stundenwert zum Zeitpunkt von `current.time` (±45 Min.). */
function nearestHourly(hourly: HourlyPoint[], currentTime: number): HourlyPoint | undefined {
  let best: HourlyPoint | undefined;
  let bestDiff = Infinity;
  for (const point of hourly) {
    const diff = Math.abs(point.time - currentTime);
    if (diff <= TOLERANCE_SECONDS && diff < bestDiff) {
      best = point;
      bestDiff = diff;
    }
  }
  return best;
}

function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return DASH;
  return `${formatNumber(value, { maximumFractionDigits: 0 })} %`;
}

function formatSignedDelta(delta: number): string {
  return `${delta >= 0 ? '+' : ''}${formatNumber(delta, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 1,
  })} hPa`;
}

export function DetailsGrid({
  current,
  hourly,
  daily,
  timezone,
  settings,
  nowMs,
}: DetailsGridProps) {
  const tempUnit = temperatureUnit(settings);
  const wind = windUnit(settings);
  const hour12 = hour12Setting(settings);

  const nearest = nearestHourly(hourly, current.time);
  const today = daily[0];

  const cloudCover = current.cloudCover ?? nearest?.cloudCover ?? null;
  const dewPointC = nearest?.dewPointC ?? null;
  const visibilityM = nearest?.visibilityM ?? null;
  const uvIndex = nearest?.uvIndex ?? null;

  const trend =
    current.pressureMsl === null
      ? null
      : pressureTrend(
          hourly.map((point) => ({ time: point.time, pressure_msl: point.pressureMsl })),
          current.pressureMsl,
          current.time,
        );

  const [fallbackNowMs] = useState(() => Date.now());
  const moon = getMoonPhase(nowMs ?? fallbackNowMs);
  const moonText = `${moon.name} (${formatNumber(moon.illumination * 100, {
    maximumFractionDigits: 0,
  })} %)`;
  const pressureText =
    current.pressureMsl === null
      ? DASH
      : `${formatNumber(current.pressureMsl, { maximumFractionDigits: 1 })} hPa${
          trend
            ? ` (${trend.label}${trend.delta !== null ? `, ${formatSignedDelta(trend.delta)} in 3 h` : ''})`
            : ''
        }`;

  const windDirection = current.windDirectionDeg;

  return (
    <section aria-labelledby="details">
      <h2 id="details">Details</h2>
      <dl>
        <div>
          <dt>Wind</dt>
          <dd>{current.windSpeedKmh === null ? DASH : formatWind(current.windSpeedKmh, wind)}</dd>
        </div>
        <div>
          <dt>Böen</dt>
          <dd>{current.windGustsKmh === null ? DASH : formatWind(current.windGustsKmh, wind)}</dd>
        </div>
        <div>
          <dt>Windrichtung</dt>
          <dd>
            {windDirection === null ? (
              DASH
            ) : (
              <>
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                  style={{
                    display: 'inline-block',
                    transform: `rotate(${windArrowRotation(windDirection)}deg)`,
                  }}
                >
                  <path d="M12 3 L19 13 H14 V21 H10 V13 H5 Z" fill="currentColor" />
                </svg>{' '}
                <span>
                  {`Wind aus ${windDirectionLabel(windDirection)}, weht nach ${windDirectionLabel(
                    (windDirection + 180) % 360,
                  )}`}
                </span>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Luftdruck</dt>
          <dd>{pressureText}</dd>
        </div>
        <div>
          <dt>Luftfeuchte</dt>
          <dd>{formatPercent(current.relativeHumidity)}</dd>
        </div>
        <div>
          <dt>Taupunkt</dt>
          <dd>{dewPointC === null ? DASH : formatTemperature(dewPointC, tempUnit)}</dd>
        </div>
        <div>
          <dt>Sicht</dt>
          <dd>
            {visibilityM === null
              ? DASH
              : `${formatNumber(visibilityM / 1000, { maximumFractionDigits: 1 })} km`}
          </dd>
        </div>
        <div>
          <dt>UV-Index</dt>
          <dd>
            {uvIndex === null
              ? DASH
              : `${formatNumber(uvIndex, {
                  maximumFractionDigits: 1,
                  minimumFractionDigits: 1,
                })} (${uvCategory(uvIndex)})`}
          </dd>
        </div>
        <div>
          <dt>Wolken</dt>
          <dd>{formatPercent(cloudCover)}</dd>
        </div>
        <div>
          <dt>Sonnenaufgang</dt>
          <dd>
            {today?.sunrise === null || today?.sunrise === undefined
              ? DASH
              : formatClock(today.sunrise, timezone, hour12)}
          </dd>
        </div>
        <div>
          <dt>Sonnenuntergang</dt>
          <dd>
            {today?.sunset === null || today?.sunset === undefined
              ? DASH
              : formatClock(today.sunset, timezone, hour12)}
          </dd>
        </div>
        <div>
          <dt>Tageslänge</dt>
          <dd>
            {today?.daylightDurationSec === null || today?.daylightDurationSec === undefined
              ? DASH
              : formatDuration(today.daylightDurationSec)}
          </dd>
        </div>
        <div>
          <dt>Sonnenscheindauer</dt>
          <dd>
            {today?.sunshineDurationSec === null || today?.sunshineDurationSec === undefined
              ? DASH
              : formatDuration(today.sunshineDurationSec)}
          </dd>
        </div>
        <div>
          <dt>Mondphase</dt>
          <dd>{moonText}</dd>
        </div>
      </dl>
    </section>
  );
}

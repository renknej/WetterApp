import type { ReactNode } from 'react';
import type { EnsembleData } from '../../api/ensemble';
import type { ForecastData } from '../../domain/types';
import { dailyBands, type MemberBand } from '../../domain/uncertainty';
import { formatDate, getDayKey } from '../../domain/time';
import { celsiusToFahrenheit } from '../../domain/units';
import type { AppSettings } from '../settings/settingsStore';
import { DailyBandBar } from '../uncertainty/DailyBandBar';

/** Tagesbänder (25–75 % / 10–90 %) der Tageshöchsttemperatur je Tages-Schlüssel. */
export function buildUncertaintyBands(
  ensemble: EnsembleData | undefined,
  forecast: ForecastData,
  settings: AppSettings,
): Record<string, ReactNode> | undefined {
  if (!ensemble || ensemble.time.length === 0) return undefined;
  const timeZone = ensemble.timezone || forecast.timezone;
  const mins = forecast.daily
    .map((day) => day.temperatureMinC)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const maxs = forecast.daily
    .map((day) => day.temperatureMaxC)
    .filter((value): value is number => value !== null && Number.isFinite(value));
  const min = mins.length > 0 ? Math.min(...mins) : 0;
  const max = maxs.length > 0 ? Math.max(...maxs) : min + 1;
  const unit = settings.temperature === 'f' ? '°F' : '°C';
  const convert = (band: MemberBand): MemberBand =>
    settings.temperature === 'f'
      ? {
          p10: celsiusToFahrenheit(band.p10),
          p25: celsiusToFahrenheit(band.p25),
          p50: celsiusToFahrenheit(band.p50),
          p75: celsiusToFahrenheit(band.p75),
          p90: celsiusToFahrenheit(band.p90),
          n: band.n,
        }
      : band;
  const bands: Record<string, ReactNode> = {};
  for (const entry of dailyBands(ensemble.time, ensemble.members.temperature_2m, timeZone, 'max')) {
    if (!entry.band) continue;
    const daily = forecast.daily.find(
      (day) => getDayKey(day.time, forecast.timezone) === entry.day,
    );
    bands[entry.day] = (
      <DailyBandBar
        key={entry.day}
        band={convert(entry.band)}
        min={min}
        max={max}
        unit={unit}
        label={`Tageshöchsttemperatur ${daily ? formatDate(daily.time, forecast.timezone) : entry.day}`}
      />
    );
  }
  return Object.keys(bands).length > 0 ? bands : undefined;
}

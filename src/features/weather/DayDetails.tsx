import type { PrecipitationUnit, TemperatureUnit, WindUnit } from '../../domain/types';
import type { DailyPoint, HourlyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { WeatherGlyph } from '../../components/WeatherGlyph';
import { getDayKey, getHour, formatClock, formatDuration } from '../../domain/time';
import { formatNumber, formatPrecip, formatTemperature, formatWind } from '../../domain/units';
import { describeWeatherCode } from '../../domain/weatherCodes';

export interface DayDetailsProps {
  day: DailyPoint;
  hours: HourlyPoint[];
  timezone: string;
  settings: AppSettings;
}

const DASH = '–';

type RawSettings = AppSettings & {
  units?: {
    temperature?: TemperatureUnit;
    wind?: WindUnit;
    precipitation?: PrecipitationUnit;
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

function precipitationUnit(settings: AppSettings): PrecipitationUnit {
  const raw = settings as RawSettings;
  if (raw.units?.precipitation) return raw.units.precipitation;
  if (raw.precipitation) return raw.precipitation;
  return 'mm';
}

interface PartOfDay {
  label: string;
  /** Ankersunde für den Repräsentanten (in der Zielzeitzone). */
  anchor: number;
  matches: (hour: number) => boolean;
}

const PARTS_OF_DAY: PartOfDay[] = [
  { label: 'Morgen', anchor: 8, matches: (hour) => hour >= 6 && hour <= 11 },
  { label: 'Mittag', anchor: 13, matches: (hour) => hour >= 12 && hour <= 14 },
  { label: 'Abend', anchor: 17, matches: (hour) => hour >= 15 && hour <= 20 },
  {
    label: 'Nacht',
    anchor: 22,
    matches: (hour) => hour >= 21 || hour <= 5,
  },
];

/**
 * Wählt aus den Stunden eines Tageszeit-Bereichs einen Repräsentanten:
 * bevorzugt die Ankerstunde, sonst die zur Ankerstunde nächstgelegene
 * Stunde des Bereichs (bei Gleichstand die frühere).
 */
function pickRepresentative(points: HourlyPoint[], timezone: string, part: PartOfDay) {
  const candidates = points.filter((point) => part.matches(getHour(point.time, timezone)));
  if (candidates.length === 0) return undefined;
  const exact = candidates.find((point) => getHour(point.time, timezone) === part.anchor);
  if (exact) return exact;
  return candidates.reduce((best, current) => {
    const currentDistance = Math.abs(getHour(current.time, timezone) - part.anchor);
    const bestDistance = Math.abs(getHour(best.time, timezone) - part.anchor);
    return currentDistance < bestDistance ? current : best;
  });
}

export function DayDetails({ day, hours, timezone, settings }: DayDetailsProps) {
  const tempUnit = temperatureUnit(settings);
  const wind = windUnit(settings);
  const precipUnit = precipitationUnit(settings);
  const hour12 = settings.hour12 === true;

  const dayKey = getDayKey(day.time, timezone);
  const dayHours = hours.filter((point) => getDayKey(point.time, timezone) === dayKey);

  return (
    <div>
      <ul>
        {PARTS_OF_DAY.map((part) => {
          const representative = pickRepresentative(dayHours, timezone, part);
          return (
            <li key={part.label}>
              <strong>{part.label}</strong>
              {representative ? (
                <>
                  {' '}
                  {formatClock(representative.time, timezone, hour12)}:{' '}
                  {representative.temperatureC === null
                    ? DASH
                    : formatTemperature(representative.temperatureC, tempUnit)}
                  {' · '}
                  {representative.precipitationProbability === null
                    ? DASH
                    : `${representative.precipitationProbability} %`}
                  {' · '}
                  {representative.windSpeedKmh === null
                    ? DASH
                    : formatWind(representative.windSpeedKmh, wind)}
                  {representative.weatherCode !== null ? (
                    <>
                      {' '}
                      <WeatherGlyph
                        category={
                          describeWeatherCode(representative.weatherCode, representative.isDay)
                            .category
                        }
                        isDay={representative.isDay}
                        size={24}
                        decorative
                      />
                    </>
                  ) : null}
                </>
              ) : (
                <>: keine Daten</>
              )}
            </li>
          );
        })}
      </ul>
      <dl>
        <dt>Regenmenge</dt>
        <dd>
          {day.precipitationSumMm === null
            ? DASH
            : formatPrecip(day.precipitationSumMm, precipUnit)}
        </dd>
        <dt>Wind max</dt>
        <dd>{day.windSpeedMaxKmh === null ? DASH : formatWind(day.windSpeedMaxKmh, wind)}</dd>
        <dt>Böen max</dt>
        <dd>{day.windGustsMaxKmh === null ? DASH : formatWind(day.windGustsMaxKmh, wind)}</dd>
        <dt>UV-Index max</dt>
        <dd>
          {day.uvIndexMax === null
            ? DASH
            : formatNumber(day.uvIndexMax, { maximumFractionDigits: 1, minimumFractionDigits: 1 })}
        </dd>
        <dt>Sonnenaufgang</dt>
        <dd>{day.sunrise === null ? DASH : formatClock(day.sunrise, timezone, hour12)}</dd>
        <dt>Sonnenuntergang</dt>
        <dd>{day.sunset === null ? DASH : formatClock(day.sunset, timezone, hour12)}</dd>
        <dt>Tageslänge</dt>
        <dd>{day.daylightDurationSec === null ? DASH : formatDuration(day.daylightDurationSec)}</dd>
      </dl>
    </div>
  );
}

import type { HourlyPoint } from '../../domain/types';
import type { TemperatureUnit } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { formatClock } from '../../domain/time';
import { formatTemperature } from '../../domain/units';
import { describeWeatherCode } from '../../domain/weatherCodes';
import { WeatherGlyph } from '../../components/WeatherGlyph';

export interface HourlyStripProps {
  hours: HourlyPoint[];
  timezone: string;
  settings: AppSettings;
}

const DASH = '—';

type RawSettings = AppSettings & {
  units?: { temperature?: TemperatureUnit };
};

function temperatureUnit(settings: AppSettings): TemperatureUnit {
  const raw = settings as RawSettings;
  if (raw.units?.temperature) return raw.units.temperature;
  if (raw.temperature) return raw.temperature;
  return 'c';
}

export function HourlyStrip({ hours, timezone, settings }: HourlyStripProps) {
  const tempUnit = temperatureUnit(settings);
  const hour12 = settings.hour12 === true;

  return (
    <div
      role="list"
      aria-label="Stundenverlauf, horizontal scrollbar"
      tabIndex={0}
      style={{
        display: 'flex',
        overflowX: 'auto',
        scrollSnapType: 'x mandatory',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      {hours.map((point) => {
        const category =
          point.weatherCode === null
            ? 'unknown'
            : describeWeatherCode(point.weatherCode, point.isDay).category;
        return (
          <div
            key={point.time}
            role="listitem"
            style={{
              flex: '0 0 72px',
              boxSizing: 'border-box',
              scrollSnapAlign: 'start',
              textAlign: 'center',
              whiteSpace: 'nowrap',
              padding: 'var(--space-2)',
            }}
          >
            <p style={{ margin: 0 }}>{formatClock(point.time, timezone, hour12)}</p>
            <WeatherGlyph category={category} isDay={point.isDay} size={32} decorative />
            <p style={{ margin: 0 }}>
              {point.temperatureC === null ? DASH : formatTemperature(point.temperatureC, tempUnit)}
            </p>
            {point.precipitationProbability !== null ? (
              <p style={{ margin: 0 }}>{`${point.precipitationProbability} %`}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

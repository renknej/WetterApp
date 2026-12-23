import type { ReactNode } from 'react';
import type { TemperatureUnit } from '../../domain/types';
import type { DailyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { WeatherGlyph } from '../../components/WeatherGlyph';
import { formatDate, formatDayLabel } from '../../domain/time';
import { formatTemperature } from '../../domain/units';
import { describeWeatherCode } from '../../domain/weatherCodes';

export interface DailyRowProps {
  day: DailyPoint;
  index: number;
  min: number;
  max: number;
  timezone: string;
  settings: AppSettings;
  nowSec: number;
  expanded: boolean;
  onToggle: () => void;
  detailsId: string;
  band?: ReactNode;
}

const DASH = '–';
const TRACK_WIDTH = 160;
const TRACK_Y = 8;

type RawSettings = AppSettings & {
  units?: { temperature?: TemperatureUnit };
};

function temperatureUnit(settings: AppSettings): TemperatureUnit {
  const raw = settings as RawSettings;
  if (raw.units?.temperature) return raw.units.temperature;
  if (raw.temperature) return raw.temperature;
  return 'c';
}

/** Prozentposition eines Werts auf der gemeinsamen Skala `min`..`max` (0–100). */
function scalePosition(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max)) return 50;
  if (max <= min) return 50;
  return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
}

export function DailyRow({
  day,
  index,
  min,
  max,
  timezone,
  settings,
  nowSec,
  expanded,
  onToggle,
  detailsId,
  band,
}: DailyRowProps) {
  const tempUnit = temperatureUnit(settings);
  const label = formatDayLabel(day.time, timezone, nowSec);
  const date = formatDate(day.time, timezone);
  const category =
    day.weatherCode === null ? 'unknown' : describeWeatherCode(day.weatherCode).category;

  const minPos = day.temperatureMinC === null ? null : scalePosition(day.temperatureMinC, min, max);
  const maxPos = day.temperatureMaxC === null ? null : scalePosition(day.temperatureMaxC, min, max);
  const lineFrom = minPos ?? maxPos;
  const lineTo = maxPos ?? minPos;
  const hasSpan = lineFrom !== null && lineTo !== null;

  return (
    <div className="daily-row" data-index={index}>
      <button
        type="button"
        className="daily-row__toggle"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={onToggle}
      >
        <span>{label}</span> <span>{date}</span>{' '}
        <WeatherGlyph category={category} isDay size={32} decorative />{' '}
        <span>
          {day.precipitationProbabilityMax === null ? DASH : `${day.precipitationProbabilityMax} %`}
        </span>{' '}
        <span>
          {day.temperatureMinC === null ? DASH : formatTemperature(day.temperatureMinC, tempUnit)}
        </span>{' '}
        <span aria-hidden="true">/</span>{' '}
        <span>
          {day.temperatureMaxC === null ? DASH : formatTemperature(day.temperatureMaxC, tempUnit)}
        </span>{' '}
        <span aria-hidden="true" style={{ display: 'inline-block', minWidth: '8rem' }}>
          <svg viewBox={`0 0 ${TRACK_WIDTH} 16`} width={TRACK_WIDTH} height={16} focusable="false">
            <line
              x1={0}
              x2={TRACK_WIDTH}
              y1={TRACK_Y}
              y2={TRACK_Y}
              stroke="var(--muted-line)"
              strokeWidth={2}
            />
            {hasSpan ? (
              <line
                x1={((lineFrom as number) / 100) * TRACK_WIDTH}
                x2={((lineTo as number) / 100) * TRACK_WIDTH}
                y1={TRACK_Y}
                y2={TRACK_Y}
                stroke="var(--ink)"
                strokeWidth={3}
              />
            ) : null}
            {minPos !== null ? (
              <circle cx={(minPos / 100) * TRACK_WIDTH} cy={TRACK_Y} r={4} fill="var(--ink)" />
            ) : null}
            {maxPos !== null ? (
              <circle cx={(maxPos / 100) * TRACK_WIDTH} cy={TRACK_Y} r={4} fill="var(--ink)" />
            ) : null}
          </svg>
        </span>
      </button>
      {band ? <div className="daily-row__band">{band}</div> : null}
    </div>
  );
}

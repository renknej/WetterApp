import { useState } from 'react';
import { scaleLinear, scaleTime, type ScaleLinear } from 'd3-scale';
import { line, area } from 'd3-shape';
import type { PrecipitationUnit, TemperatureUnit, WindUnit } from '../../domain/types';
import type { HourlyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { formatClock } from '../../domain/time';
import {
  celsiusToFahrenheit,
  formatNumber,
  formatPrecip,
  formatTemperature,
  formatWind,
  kmhToMs,
  kmhToMph,
} from '../../domain/units';

export type HourlyChartMode = 'temperature' | 'precipitation' | 'wind';

export interface HourlyChartProps {
  hours: HourlyPoint[];
  timezone: string;
  settings: AppSettings;
}

const DASH = '—';

const MODES: { id: HourlyChartMode; label: string }[] = [
  { id: 'temperature', label: 'Temperatur' },
  { id: 'precipitation', label: 'Niederschlag' },
  { id: 'wind', label: 'Wind' },
];

const WIDTH = 720;
const HEIGHT = 280;
const MARGIN = { top: 16, right: 16, bottom: 36, left: 48 };
const PLOT_WIDTH = WIDTH - MARGIN.left - MARGIN.right;
const PLOT_HEIGHT = HEIGHT - MARGIN.top - MARGIN.bottom;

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

function toDisplayTemp(celsius: number, unit: TemperatureUnit): number {
  return unit === 'f' ? celsiusToFahrenheit(celsius) : celsius;
}

function toDisplayWind(kmh: number, unit: WindUnit): number {
  if (unit === 'ms') return kmhToMs(kmh);
  if (unit === 'mph') return kmhToMph(kmh);
  return kmh;
}

function windLabel(unit: WindUnit): string {
  return unit === 'ms' ? 'm/s' : unit === 'mph' ? 'mph' : 'km/h';
}

interface ChartPoint {
  time: Date;
  value: number | null;
}

function numericValues(values: (number | null)[]): number[] {
  return values.filter((value): value is number => value !== null && Number.isFinite(value));
}

function paddedDomain(values: number[], padRatio = 0.1): [number, number] {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const pad = span > 0 ? span * padRatio : 1;
  return [min - pad, max + pad];
}

function finitePath(path: string | null | undefined): string | undefined {
  if (path === null || path === undefined || path.includes('NaN')) return undefined;
  return path;
}

export function HourlyChart({ hours, timezone, settings }: HourlyChartProps) {
  const [mode, setMode] = useState<HourlyChartMode>('temperature');
  const hour12 = settings.hour12 === true;
  const tempUnit = temperatureUnit(settings);
  const wind = windUnit(settings);
  const precipUnit = precipitationUnit(settings);

  const xDomain: [Date, Date] | null =
    hours.length > 0
      ? [new Date(hours[0].time * 1000), new Date(hours[hours.length - 1].time * 1000)]
      : null;

  const xScale = xDomain !== null ? scaleTime().domain(xDomain).range([0, PLOT_WIDTH]) : null;

  const clockOf = (date: Date): string =>
    formatClock(Math.floor(date.getTime() / 1000), timezone, hour12);

  const xTicks: Date[] =
    xScale !== null && hours.length > 0
      ? [0, 24, 48, 72, 96].map((offset) => new Date(hours[0].time * 1000 + offset * 3600 * 1000))
      : [];

  // ---- Modus-spezifische Daten -------------------------------------------
  let yScale: ScaleLinear<number, number> | null = null;
  let yRightScale: ScaleLinear<number, number> | null = null;
  let primaryPath: string | undefined;
  let secondaryPath: string | undefined;
  let secondaryArea: string | undefined;
  let bars: { x: number; height: number; y: number; key: number }[] = [];
  let summary: string;
  let yUnitLabel = '';

  if (xScale !== null && hours.length > 0) {
    if (mode === 'temperature') {
      const points: ChartPoint[] = hours.map((point) => ({
        time: new Date(point.time * 1000),
        value: point.temperatureC === null ? null : toDisplayTemp(point.temperatureC, tempUnit),
      }));
      const values = numericValues(points.map((point) => point.value));
      if (values.length > 0) {
        const y = scaleLinear().domain(paddedDomain(values)).range([PLOT_HEIGHT, 0]);
        yScale = y;
        const generator = line<ChartPoint>()
          .defined((d) => d.value !== null)
          .x((d) => xScale(d.time))
          .y((d) => y(d.value as number));
        primaryPath = finitePath(generator(points));
        yUnitLabel = tempUnit === 'f' ? '°F' : '°C';
        summary = `Temperaturverlauf von ${clockOf(new Date(hours[0].time * 1000))} bis ${clockOf(new Date(hours[hours.length - 1].time * 1000))}: Minimum ${formatNumber(Math.min(...values), { maximumFractionDigits: 0 })} ${yUnitLabel}, Maximum ${formatNumber(Math.max(...values), { maximumFractionDigits: 0 })} ${yUnitLabel}.`;
      } else {
        summary = `Temperaturverlauf von ${clockOf(new Date(hours[0].time * 1000))} bis ${clockOf(new Date(hours[hours.length - 1].time * 1000))}: keine Temperaturwerte verfügbar.`;
      }
    } else if (mode === 'precipitation') {
      const amountPoints: ChartPoint[] = hours.map((point) => ({
        time: new Date(point.time * 1000),
        value: point.precipitationMm,
      }));
      const probPoints: ChartPoint[] = hours.map((point) => ({
        time: new Date(point.time * 1000),
        value: point.precipitationProbability,
      }));
      const amountValues = numericValues(amountPoints.map((point) => point.value));
      const probValues = numericValues(probPoints.map((point) => point.value));
      const y = scaleLinear().domain([0, 100]).range([PLOT_HEIGHT, 0]);
      yScale = y;
      const yRight = scaleLinear()
        .domain(amountValues.length > 0 ? [0, Math.max(...amountValues) * 1.15 || 1] : [0, 1])
        .range([PLOT_HEIGHT, 0]);
      yRightScale = yRight;
      const barWidth = Math.max(2, PLOT_WIDTH / Math.max(hours.length, 1) - 2);
      bars = probPoints
        .map((point, index) => {
          if (point.value === null) return null;
          const x = xScale(point.time) - barWidth / 2;
          const barY = y(point.value);
          return { x, height: PLOT_HEIGHT - barY, y: barY, key: hours[index].time };
        })
        .filter((bar): bar is NonNullable<typeof bar> => bar !== null);
      const amountGenerator = line<ChartPoint>()
        .defined((d) => d.value !== null)
        .x((d) => xScale(d.time))
        .y((d) => yRight(d.value as number));
      primaryPath = finitePath(amountGenerator(amountPoints));
      secondaryArea = finitePath(
        area<ChartPoint>()
          .defined((d) => d.value !== null)
          .x((d) => xScale(d.time))
          .y0(PLOT_HEIGHT)
          .y1((d) => yRight(d.value as number))(amountPoints),
      );
      yUnitLabel = '%';
      summary = `Niederschlag von ${clockOf(new Date(hours[0].time * 1000))} bis ${clockOf(new Date(hours[hours.length - 1].time * 1000))}: maximale Niederschlagswahrscheinlichkeit ${probValues.length > 0 ? `${formatNumber(Math.max(...probValues), { maximumFractionDigits: 0 })} %` : 'unbekannt'}, maximale Niederschlagsmenge ${amountValues.length > 0 ? formatPrecip(Math.max(...amountValues), precipUnit) : 'unbekannt'}.`;
    } else {
      const speedPoints: ChartPoint[] = hours.map((point) => ({
        time: new Date(point.time * 1000),
        value: point.windSpeedKmh === null ? null : toDisplayWind(point.windSpeedKmh, wind),
      }));
      const gustPoints: ChartPoint[] = hours.map((point) => ({
        time: new Date(point.time * 1000),
        value: point.windGustsKmh === null ? null : toDisplayWind(point.windGustsKmh, wind),
      }));
      const allValues = numericValues([
        ...speedPoints.map((point) => point.value),
        ...gustPoints.map((point) => point.value),
      ]);
      if (allValues.length > 0) {
        const [low, high] = paddedDomain(allValues);
        const y = scaleLinear()
          .domain([Math.max(0, low), high])
          .range([PLOT_HEIGHT, 0]);
        yScale = y;
        const speedGenerator = line<ChartPoint>()
          .defined((d) => d.value !== null)
          .x((d) => xScale(d.time))
          .y((d) => y(d.value as number));
        const gustGenerator = line<ChartPoint>()
          .defined((d) => d.value !== null)
          .x((d) => xScale(d.time))
          .y((d) => y(d.value as number));
        primaryPath = finitePath(speedGenerator(speedPoints));
        secondaryPath = finitePath(gustGenerator(gustPoints));
        yUnitLabel = windLabel(wind);
        const speedValues = numericValues(speedPoints.map((point) => point.value));
        const gustValues = numericValues(gustPoints.map((point) => point.value));
        summary = `Windverlauf von ${clockOf(new Date(hours[0].time * 1000))} bis ${clockOf(new Date(hours[hours.length - 1].time * 1000))}: maximale Windgeschwindigkeit ${speedValues.length > 0 ? formatNumber(Math.max(...speedValues), { maximumFractionDigits: 0 }) : 'unbekannt'} ${yUnitLabel}, maximale Böen ${gustValues.length > 0 ? formatNumber(Math.max(...gustValues), { maximumFractionDigits: 0 }) : 'unbekannt'} ${yUnitLabel}.`;
      } else {
        summary = `Windverlauf von ${clockOf(new Date(hours[0].time * 1000))} bis ${clockOf(new Date(hours[hours.length - 1].time * 1000))}: keine Windwerte verfügbar.`;
      }
    }
  } else {
    summary = 'Stundenverlauf: keine Daten verfügbar.';
  }

  const yTicks = yScale ? yScale.ticks(5).filter((tick) => Number.isFinite(tick)) : [];
  const yRightTicks =
    yRightScale && mode === 'precipitation'
      ? yRightScale.ticks(4).filter((tick) => Number.isFinite(tick))
      : [];
  const tableRows = hours.filter((_, index) => index % 3 === 0);

  return (
    <div>
      <div role="group" aria-label="Diagrammgröße" className="hourly-chart__switcher">
        {MODES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="btn btn-secondary hourly-chart__toggle"
            aria-pressed={mode === entry.id}
            onClick={() => setMode(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {xScale === null ? (
        <p>Keine Stundendaten verfügbar.</p>
      ) : (
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          width="100%"
          role="img"
          aria-label={summary}
          style={{ display: 'block', background: 'transparent' }}
        >
          <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
            {yTicks.map((tick) => (
              <g key={`grid-${tick}`}>
                <line
                  x1={0}
                  x2={PLOT_WIDTH}
                  y1={yScale ? yScale(tick) : 0}
                  y2={yScale ? yScale(tick) : 0}
                  stroke="var(--muted-line)"
                  strokeWidth={1}
                />
                <text
                  x={-8}
                  y={yScale ? yScale(tick) : 0}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fill="var(--graphite)"
                  fontSize={11}
                >
                  {mode === 'precipitation'
                    ? `${formatNumber(tick, { maximumFractionDigits: 0 })} %`
                    : `${formatNumber(tick, { maximumFractionDigits: 0 })} ${yUnitLabel}`}
                </text>
              </g>
            ))}
            {mode === 'precipitation' &&
              yRightTicks.map((tick) => (
                <text
                  key={`right-${tick}`}
                  x={PLOT_WIDTH + 8}
                  y={yRightScale ? yRightScale(tick) : 0}
                  dominantBaseline="middle"
                  fill="var(--graphite)"
                  fontSize={11}
                >
                  {formatPrecip(tick, precipUnit)}
                </text>
              ))}
            {xTicks.map((tick) => (
              <text
                key={tick.getTime()}
                x={xScale(tick)}
                y={PLOT_HEIGHT + 20}
                textAnchor="middle"
                fill="var(--graphite)"
                fontSize={11}
              >
                {clockOf(tick)}
              </text>
            ))}
            {mode === 'precipitation' &&
              bars.map((bar) => (
                <rect
                  key={bar.key}
                  x={bar.x}
                  y={bar.y}
                  width={Math.max(2, PLOT_WIDTH / Math.max(hours.length, 1) - 2)}
                  height={bar.height}
                  fill="var(--ink)"
                  opacity={0.35}
                />
              ))}
            {secondaryArea ? (
              <path d={secondaryArea} fill="var(--ink)" opacity={0.08} stroke="none" />
            ) : null}
            {primaryPath ? (
              <path
                d={primaryPath}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={mode === 'wind' ? 2.5 : 2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {secondaryPath ? (
              <path
                d={secondaryPath}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={1}
                strokeDasharray="4 3"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : null}
            {mode === 'precipitation' &&
              hours.map((point) => {
                if (point.precipitationMm === null || !yRightScale) return null;
                return (
                  <circle
                    key={point.time}
                    cx={xScale(new Date(point.time * 1000))}
                    cy={yRightScale(point.precipitationMm)}
                    r={2}
                    fill="var(--ink)"
                  />
                );
              })}
          </g>
        </svg>
      )}

      <details>
        <summary className="hourly-chart__summary">Datentabelle</summary>
        <table>
          <thead>
            <tr>
              <th>Zeit</th>
              <th>Temperatur</th>
              <th>Regenwahrscheinlichkeit</th>
              <th>Niederschlag</th>
              <th>Wind</th>
              <th>Böen</th>
            </tr>
          </thead>
          <tbody>
            {tableRows.map((point) => (
              <tr key={point.time}>
                <td>{formatClock(point.time, timezone, hour12)}</td>
                <td>
                  {point.temperatureC === null
                    ? DASH
                    : formatTemperature(point.temperatureC, tempUnit)}
                </td>
                <td>
                  {point.precipitationProbability === null
                    ? DASH
                    : `${point.precipitationProbability} %`}
                </td>
                <td>
                  {point.precipitationMm === null
                    ? DASH
                    : formatPrecip(point.precipitationMm, precipUnit)}
                </td>
                <td>{point.windSpeedKmh === null ? DASH : formatWind(point.windSpeedKmh, wind)}</td>
                <td>{point.windGustsKmh === null ? DASH : formatWind(point.windGustsKmh, wind)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

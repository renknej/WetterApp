import { scaleLinear } from 'd3-scale';
import { area, line } from 'd3-shape';
import type { MemberBand } from '../../domain/uncertainty';
import { formatNumber } from '../../domain/units';

export interface RangeChartPoint {
  label: string;
  band: MemberBand | null;
  deterministic: number | null;
}

export interface RangeChartProps {
  points: RangeChartPoint[];
  unit: string;
  minLabel?: string;
  width?: number;
  height?: number;
  ariaLabel: string;
}

// Deterministische Linie: stroke-dasharray "3 3" (gestrichelt).
const DETERMINISTIC_DASH: Record<string, string> = { 'stroke-dasharray': '3 3' };

const DEFAULT_WIDTH = 720;
const DEFAULT_HEIGHT = 280;
const MARGIN = { top: 16, right: 16, bottom: 36, left: 48 };

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function finitePath(path: string | null | undefined): string | undefined {
  if (path === null || path === undefined) return undefined;
  if (path.includes('NaN') || path.includes('Infinity')) return undefined;
  return path;
}

/** Bereich mit Polsterung; leere/degenerierte Eingaben ergeben `[0, 1]`. */
function paddedDomain(values: number[]): [number, number] {
  if (values.length === 0) return [0, 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const pad = span > 0 ? span * 0.1 : 1;
  return [min - pad, max + pad];
}

export function RangeChart({
  points,
  unit,
  minLabel,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  ariaLabel,
}: RangeChartProps) {
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = height - MARGIN.top - MARGIN.bottom;

  const xScale =
    points.length === 0
      ? null
      : scaleLinear()
          .domain(points.length > 1 ? [0, points.length - 1] : [0, 0])
          .range([0, plotWidth]);

  const allValues: number[] = [];
  for (const point of points) {
    if (point.band) {
      allValues.push(
        ...[point.band.p10, point.band.p25, point.band.p50, point.band.p75, point.band.p90].filter(
          isFiniteNumber,
        ),
      );
    }
    if (isFiniteNumber(point.deterministic)) allValues.push(point.deterministic);
  }

  const yScale =
    xScale !== null && allValues.length > 0
      ? scaleLinear().domain(paddedDomain(allValues)).range([plotHeight, 0])
      : null;

  const xTicks: { index: number; label: string }[] = [];
  if (xScale) {
    const step = points.length > 8 ? 2 : 1;
    for (let index = 0; index < points.length; index += step) {
      xTicks.push({ index, label: points[index].label });
    }
    if (points.length > 0 && xTicks[xTicks.length - 1]?.index !== points.length - 1) {
      xTicks.push({ index: points.length - 1, label: points[points.length - 1].label });
    }
  }

  const yTicks = yScale ? yScale.ticks(4).filter((tick) => Number.isFinite(tick)) : [];

  const bandArea = (upper: (band: MemberBand) => number, lower: (band: MemberBand) => number) => {
    if (!xScale || !yScale) return undefined;
    const data = points.map((point) => ({
      value:
        point.band && isFiniteNumber(upper(point.band)) && isFiniteNumber(lower(point.band))
          ? point.band
          : null,
    }));
    return finitePath(
      area<(typeof data)[number]>()
        .defined((d) => d.value !== null)
        .x((_d, index) => xScale(index))
        .y0((d) => yScale(lower(d.value as MemberBand)))
        .y1((d) => yScale(upper(d.value as MemberBand)))(data),
    );
  };

  const bandLine = (pick: (band: MemberBand) => number) => {
    if (!xScale || !yScale) return undefined;
    const data = points.map((point) => ({
      value: point.band && isFiniteNumber(pick(point.band)) ? pick(point.band) : null,
    }));
    return finitePath(
      line<(typeof data)[number]>()
        .defined((d) => d.value !== null)
        .x((_d, index) => xScale(index))
        .y((d) => yScale(d.value as number))(data),
    );
  };

  const deterministicPath = (() => {
    if (!xScale || !yScale) return undefined;
    const data = points.map((point) => ({
      value: isFiniteNumber(point.deterministic) ? point.deterministic : null,
    }));
    return finitePath(
      line<(typeof data)[number]>()
        .defined((d) => d.value !== null)
        .x((_d, index) => xScale(index))
        .y((d) => yScale(d.value as number))(data),
    );
  })();

  const outerPath = bandArea(
    (band) => band.p90,
    (band) => band.p10,
  );
  const innerPath = bandArea(
    (band) => band.p75,
    (band) => band.p25,
  );
  const medianPath = bandLine((band) => band.p50);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height="auto"
      role="img"
      aria-label={ariaLabel}
      style={{ display: 'block' }}
    >
      <title>{ariaLabel}</title>
      {xScale && yScale ? (
        <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
          {yTicks.map((tick) => (
            <g key={`grid-${tick}`}>
              <line
                x1={0}
                x2={plotWidth}
                y1={yScale(tick)}
                y2={yScale(tick)}
                stroke="var(--muted-line)"
                strokeWidth={1}
              />
              <text
                x={-8}
                y={yScale(tick)}
                textAnchor="end"
                dominantBaseline="middle"
                fill="var(--graphite)"
                fontSize={11}
              >
                {`${formatNumber(tick, { maximumFractionDigits: 0 })} ${unit}`}
              </text>
            </g>
          ))}
          <line
            x1={0}
            x2={plotWidth}
            y1={plotHeight}
            y2={plotHeight}
            stroke="var(--line)"
            strokeWidth={1}
          />
          {minLabel ? (
            <text x={-8} y={plotHeight + 16} textAnchor="end" fill="var(--graphite)" fontSize={10}>
              {minLabel}
            </text>
          ) : null}
          {xTicks.map(({ index, label }) => (
            <text
              key={`x-${index}`}
              x={xScale(index)}
              y={plotHeight + 20}
              textAnchor="middle"
              fill="var(--graphite)"
              fontSize={11}
            >
              {label}
            </text>
          ))}
          {outerPath ? (
            <path
              data-role="band-p10-p90"
              d={outerPath}
              fill="var(--fog)"
              opacity={0.9}
              stroke="none"
            />
          ) : null}
          {innerPath ? (
            <path
              data-role="band-p25-p75"
              d={innerPath}
              fill="var(--muted-line)"
              opacity={0.6}
              stroke="none"
            />
          ) : null}
          {medianPath ? (
            <path
              data-role="median"
              d={medianPath}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
          {deterministicPath ? (
            <path
              data-role="deterministic"
              d={deterministicPath}
              fill="none"
              stroke="var(--graphite)"
              strokeWidth={1.5}
              {...DETERMINISTIC_DASH}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
        </g>
      ) : null}
    </svg>
  );
}

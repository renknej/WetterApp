import type { MemberBand } from '../../domain/uncertainty';
import { formatNumber } from '../../domain/units';

export interface DailyBandBarProps {
  band: MemberBand | null;
  min: number;
  max: number;
  unit: string;
  label: string;
}

const TRACK_WIDTH = 160;
const TRACK_Y = 8;
const BAR_HEIGHT = 5;

/** Prozentposition eines Werts auf der gemeinsamen Skala `min`..`max` (0–100). */
function scalePosition(value: number, min: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return 50;
  }
  return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
}

function isFiniteNumber(value: number): boolean {
  return Number.isFinite(value);
}

function formatRounded(value: number): string {
  return formatNumber(value, { maximumFractionDigits: 0 });
}

export function DailyBandBar({ band, min, max, unit, label }: DailyBandBarProps) {
  const valid =
    band !== null &&
    Number.isFinite(min) &&
    Number.isFinite(max) &&
    max > min &&
    [band.p10, band.p25, band.p50, band.p75, band.p90].every(isFiniteNumber);

  if (!valid) {
    return (
      <span className="daily-band-bar daily-band-bar--unavailable">
        Unsicherheit nicht verfügbar
      </span>
    );
  }

  const ariaLabel = `${label}: 25–75 %: ${formatRounded(band.p25)} bis ${formatRounded(band.p75)} ${unit} · 10–90 %: ${formatRounded(band.p10)} bis ${formatRounded(band.p90)} ${unit}`;

  const p10Pos = scalePosition(band.p10, min, max);
  const p90Pos = scalePosition(band.p90, min, max);
  const p25Pos = scalePosition(band.p25, min, max);
  const p75Pos = scalePosition(band.p75, min, max);
  const p50Pos = scalePosition(band.p50, min, max);
  const toX = (position: number): number => (position / 100) * TRACK_WIDTH;

  return (
    <svg
      viewBox={`0 0 ${TRACK_WIDTH} 16`}
      width={TRACK_WIDTH}
      height={16}
      role="img"
      aria-label={ariaLabel}
      focusable="false"
      style={{ display: 'block' }}
    >
      <line
        data-role="band-p10-p90"
        x1={toX(p10Pos)}
        x2={toX(p90Pos)}
        y1={TRACK_Y}
        y2={TRACK_Y}
        stroke="var(--muted-line)"
        strokeWidth={2}
      />
      <rect
        data-role="band-p25-p75"
        x={toX(Math.min(p25Pos, p75Pos))}
        y={TRACK_Y - BAR_HEIGHT / 2}
        width={Math.abs(toX(p75Pos) - toX(p25Pos))}
        height={BAR_HEIGHT}
        fill="var(--ink)"
      />
      <circle
        data-role="median"
        cx={toX(p50Pos)}
        cy={TRACK_Y}
        r={3.5}
        fill="var(--paper)"
        stroke="var(--ink)"
        strokeWidth={2}
      />
    </svg>
  );
}

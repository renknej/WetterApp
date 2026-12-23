import type { MinutelyPoint } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { describeNowcast, NOWCAST_THRESHOLD_MM, type NowcastPoint } from '../../domain/nowcast';
import { formatPrecip } from '../../domain/units';
import { formatClock } from '../../domain/time';
import './weather.css';

export interface NowcastProps {
  points: MinutelyPoint[];
  timezone: string;
  now?: number;
  settings?: AppSettings;
}

const MAX_BAR_HEIGHT = 48;

function toNowcastPoints(points: MinutelyPoint[]): NowcastPoint[] {
  return points.map((point) => ({ time: point.time, precipitation: point.precipitationMm }));
}

function nowcastText(points: MinutelyPoint[]): string {
  const description = describeNowcast(toNowcastPoints(points));
  switch (description.kind) {
    case 'dry':
      return 'In den nächsten 2 Stunden kein Niederschlag erwartet.';
    case 'starts':
      return description.stopsInMinutes !== undefined
        ? `Niederschlag beginnt in ca. ${description.startsInMinutes} Min. und zieht in ca. ${description.stopsInMinutes} Min. wieder ab.`
        : `Niederschlag beginnt in ca. ${description.startsInMinutes} Min.`;
    case 'stops':
      return `Niederschlag zieht in ca. ${description.stopsInMinutes} Min. ab.`;
    case 'ongoing':
      return description.stopsInMinutes !== undefined
        ? `Niederschlag zieht in ca. ${description.stopsInMinutes} Min. ab.`
        : 'Niederschlag hält in den nächsten 2 Stunden an.';
  }
}

export function Nowcast({ points, timezone, settings }: NowcastProps) {
  const unit = settings?.precipitation ?? 'mm';
  const hour12 = settings?.hour12 ?? false;
  const values = points.map((point) => point.precipitationMm ?? 0);
  const maxValue = values.reduce((max, value) => Math.max(max, value), 0);
  const chartLabel = `Niederschlag in den nächsten 2 Stunden. Spitzenwert: ${formatPrecip(maxValue, unit)} in 15 Minuten.`;

  return (
    <section className="section nowcast" aria-labelledby="nowcast-heading">
      <h2 id="nowcast-heading">Nowcast</h2>
      <p className="label">Nowcast (15-Minuten-Modell)</p>
      <p>{nowcastText(points)}</p>
      <p className="nowcast__peak">Spitzenwert: {formatPrecip(maxValue, unit)} in 15 Min.</p>
      <ul className="nowcast__chart" aria-label={chartLabel}>
        {points.map((point) => {
          const value = point.precipitationMm ?? 0;
          const isTrace = value < NOWCAST_THRESHOLD_MM;
          const height = isTrace ? 6 : Math.max(4, Math.round(value * MAX_BAR_HEIGHT));
          const label = `${formatClock(point.time, timezone, hour12)}: ${formatPrecip(value, unit)}`;
          return (
            <li key={point.time} className="nowcast__item" aria-label={label}>
              <span className="nowcast__track">
                <span
                  className={isTrace ? 'nowcast-bar nowcast-bar--empty' : 'nowcast-bar'}
                  style={{ height: `${height}px` }}
                />
              </span>
              <span className="nowcast-bar-label">{label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

import './map.css';

import { formatDateTime } from '../../domain/time';

export interface TimelineProps {
  times: number[];
  index: number;
  playing: boolean;
  reducedMotion: boolean;
  timezone: string;
  hour12: boolean;
  onIndexChange: (i: number) => void;
  onTogglePlay: () => void;
  onNow: () => void;
}

/** Zeitleiste der Karte: Range-Slider, Schritt-Buttons, „Jetzt" und Play/Pause. */
export function Timeline({
  times,
  index,
  playing,
  reducedMotion,
  timezone,
  hour12,
  onIndexChange,
  onTogglePlay,
  onNow,
}: TimelineProps) {
  if (times.length === 0) return null;

  const safeIndex = Math.min(Math.max(index, 0), times.length - 1);
  const formatted = formatDateTime(times[safeIndex], timezone, hour12);
  const playDisabled = reducedMotion || times.length < 2;

  return (
    <div className="map-timeline">
      <p aria-live="polite" className="map-timeline__time">
        {formatted}
      </p>
      <div className="map-timeline__controls">
        <button
          type="button"
          className="map-timeline__button"
          aria-label="Vorheriger Zeitschritt"
          disabled={safeIndex <= 0}
          onClick={() => onIndexChange(safeIndex - 1)}
        >
          ‹
        </button>
        <input
          type="range"
          className="map-timeline__range"
          min={0}
          max={times.length - 1}
          step={1}
          value={safeIndex}
          aria-label="Zeitschritt"
          aria-valuetext={formatted}
          onChange={(event) => onIndexChange(Number(event.target.value))}
        />
        <button
          type="button"
          className="map-timeline__button"
          aria-label="Nächster Zeitschritt"
          disabled={safeIndex >= times.length - 1}
          onClick={() => onIndexChange(safeIndex + 1)}
        >
          ›
        </button>
      </div>
      <div className="map-timeline__actions">
        <button type="button" className="map-timeline__button" onClick={onNow}>
          Jetzt
        </button>
        <button
          type="button"
          className="map-timeline__button"
          aria-pressed={playing}
          disabled={playDisabled}
          onClick={onTogglePlay}
        >
          {playing ? 'Pause' : 'Abspielen'}
        </button>
      </div>
    </div>
  );
}

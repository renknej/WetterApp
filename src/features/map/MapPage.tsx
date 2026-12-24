import './map.css';

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';

import { useRadarMaps } from '../../api/queries';
import type { RadarFrame } from '../../api/radar';
import { formatDateTime } from '../../domain/time';
import { useOnline } from '../../pwa/useOnline';
import { usePlaces } from '../places/usePlaces';
import { useSettings } from '../settings/useSettings';
import { MapFallback } from './MapFallback';
import { Timeline } from './Timeline.tsx';
import { nearestFrameIndex } from './timeline';
import { useReducedMotion } from './useReducedMotion';
import { supportsWebGL2 } from './webgl';

const BigPictureMap = lazy(() => import('./BigPictureMap'));

const PLAYBACK_INTERVAL_MS = 500;
const EMPTY_FRAMES: RadarFrame[] = [];

export default function MapPage() {
  const { layer: layerParam } = useParams<{ layer?: string }>();
  const reducedMotion = useReducedMotion();
  const { activePlace } = usePlaces();
  const { settings } = useSettings();
  const online = useOnline();
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  // WebGL2-Verfügbarkeit und „jetzt" einmalig vor dem ersten Mount prüfen.
  const [webglSupported] = useState<boolean>(() => supportsWebGL2());
  const [nowMs] = useState<number>(() => Date.now());

  const { data: radar, isLoading, error, refetch } = useRadarMaps();

  const frames = useMemo<RadarFrame[]>(() => radar?.frames ?? EMPTY_FRAMES, [radar]);
  const host = radar?.host ?? '';
  const times = useMemo<number[]>(() => frames.map((frame) => frame.time), [frames]);

  // Neu geladene Frames: Wiedergabe stoppen und Frame zu „jetzt" setzen.
  const timesKey = times.join(',');
  const [prevTimesKey, setPrevTimesKey] = useState<string>(timesKey);
  if (prevTimesKey !== timesKey) {
    setPrevTimesKey(timesKey);
    setPlaying(false);
    if (times.length > 0) {
      const index = nearestFrameIndex(times, nowMs);
      if (index >= 0) setFrameIndex(index);
    } else {
      setFrameIndex(0);
    }
  }

  const safeIndex =
    times.length > 0 ? Math.min(Math.max(frameIndex, 0), times.length - 1) : 0;
  const currentPath: string | null = frames.length > 0 ? (frames[safeIndex]?.path ?? null) : null;
  const frameTimeSec: number | null = times.length > 0 ? (times[safeIndex] ?? null) : null;
  const timezone = activePlace?.timezone ?? 'Europe/Berlin';
  const dark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  const place = activePlace
    ? { name: activePlace.name, latitude: activePlace.latitude, longitude: activePlace.longitude }
    : { name: 'Deutschland', latitude: Number.NaN, longitude: Number.NaN };

  // Aktuellen Frame-Index für den Wiedergabe-Intervall bereithalten.
  const frameIndexRef = useRef(frameIndex);
  useEffect(() => {
    frameIndexRef.current = frameIndex;
  }, [frameIndex]);

  // Wiedergabe: Intervall nur bei playing, ohne reducedMotion und >1 Frame.
  // Startet beim aktuellen Frame und stoppt am letzten gelieferten Frame.
  useEffect(() => {
    if (!playing || reducedMotion || times.length <= 1) return;
    let step = frameIndexRef.current;
    const id = window.setInterval(() => {
      step += 1;
      if (step >= times.length) {
        setPlaying(false);
        window.clearInterval(id);
        return;
      }
      setFrameIndex(step);
    }, PLAYBACK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [playing, reducedMotion, times]);

  // Legacy-Routen `#/karte/:layer` → `#/karte`.
  if (layerParam !== undefined) {
    return <Navigate to="/karte" replace />;
  }

  const radarError = error ? true : false;

  return (
    <div>
      <Link to="/">Zurück zum Wetter</Link>
      <h1>Regenradar</h1>

      {isLoading && <p>Radar wird geladen …</p>}
      {radarError && (
        <div>
          <p role="alert">Radar derzeit nicht verfügbar</p>
          <button type="button" onClick={() => void refetch()}>
            Erneut versuchen
          </button>
        </div>
      )}
      {mapError && mapError !== 'Karte konnte nicht geladen werden.' && (
        <p role="alert">{mapError}</p>
      )}
      {!online && <p role="status">Karte ist offline nicht verfügbar.</p>}

      <div className="map-container">
        {!webglSupported ? (
          <MapFallback frameTimeSec={frameTimeSec} />
        ) : (
          <Suspense fallback={<p>Karte wird geladen …</p>}>
            <BigPictureMap
              host={host}
              path={currentPath}
              place={place}
              dark={dark}
              onLayerError={(message) => setMapError(message)}
            />
          </Suspense>
        )}
      </div>

      {times.length > 0 && (
        <Timeline
          times={times}
          index={safeIndex}
          playing={playing}
          reducedMotion={reducedMotion}
          timezone={timezone}
          hour12={settings.hour12}
          onIndexChange={setFrameIndex}
          onTogglePlay={() => {
            if (reducedMotion || times.length <= 1) return;
            setPlaying((value) => !value);
          }}
          onNow={() => {
            const index = nearestFrameIndex(times, Date.now());
            if (index >= 0) setFrameIndex(index);
          }}
        />
      )}

      {frameTimeSec !== null && (
        <p>Radar · {formatDateTime(frameTimeSec, timezone, settings.hour12)}</p>
      )}

      <p>
        <a href="https://www.openstreetmap.org/copyright">
          OpenFreeMap © OpenMapTiles · Data from OpenStreetMap
        </a>
      </p>
      <p>
        <a href="https://www.rainviewer.com/">Regenradar: RainViewer</a>
      </p>
      <p>Kartenkacheln werden nicht offline gespeichert.</p>
    </div>
  );
}

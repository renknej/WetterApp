import './map.css';

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';

import { formatDateTime } from '../../domain/time';
import { usePlaces } from '../places/usePlaces';
import { useSettings } from '../settings/useSettings';
import { useOnline } from '../../pwa/useOnline';
import { LAYERS, type MapLayer, type MapLayerId } from './layers';
import { computeTimeline, nearestFrameIndex } from './timeline';
import { LayerChips } from './LayerChips';
import { Legend } from './Legend';
import { MapFallback } from './MapFallback';
import { Timeline } from './Timeline.tsx';
import { useLayerCapabilities } from './useLayerCapabilities';
import { useReducedMotion } from './useReducedMotion';
import { supportsWebGL2 } from './webgl';
import { buildWmsGetMapUrl, europeBbox3857, germanyBbox3857 } from './wms';

const BigPictureMap = lazy(() => import('./BigPictureMap'));

function isMapLayerId(value: string | undefined): value is MapLayerId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LAYERS, value);
}

export default function MapPage() {
  const { layer: layerParam } = useParams<{ layer?: string }>();
  const navigate = useNavigate();
  const layer: MapLayer = isMapLayerId(layerParam) ? LAYERS[layerParam] : LAYERS.lage;
  const layerIsValid = isMapLayerId(layerParam);
  const reducedMotion = useReducedMotion();
  const { activePlace } = usePlaces();
  const { settings } = useSettings();
  const online = useOnline();
  const [frameIndex, setFrameIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [layerError, setLayerError] = useState<string | null>(null);
  // WebGL2-Verfügbarkeit einmalig vor dem ersten Mount der Karte prüfen.
  const [webglSupported] = useState<boolean>(() => supportsWebGL2());
  const [nowMs] = useState<number>(() => Date.now());

  const { metas, isLoading, error, refetch } = useLayerCapabilities(layer);

  const timeline = useMemo<number[]>(() => {
    if (layer.stepMinutes === 0) return [];
    return computeTimeline(
      metas.map((meta) => [meta]),
      layer.stepMinutes,
      nowMs,
      layer.maxFrames,
    );
  }, [metas, layer, nowMs]);

  // Layerwechsel oder neu geladene Metas: State während des Renders
  // anpassen (Wiedergabe stoppen, Fehler zurücksetzen, Frame zu „jetzt").
  const timelineKey = timeline.join(',');
  const [prevLayerId, setPrevLayerId] = useState(layer.id);
  const [prevTimelineKey, setPrevTimelineKey] = useState<string>(timelineKey);
  if (prevLayerId !== layer.id || prevTimelineKey !== timelineKey) {
    if (prevLayerId !== layer.id) {
      setPrevLayerId(layer.id);
      setPlaying(false);
      setLayerError(null);
    }
    if (prevTimelineKey !== timelineKey) {
      setPrevTimelineKey(timelineKey);
      if (timeline.length > 0) {
        const index = nearestFrameIndex(timeline, nowMs);
        if (index >= 0) setFrameIndex(index);
      }
    }
  }

  const safeIndex =
    timeline.length > 0 ? Math.min(Math.max(frameIndex, 0), timeline.length - 1) : 0;
  const frameTimeSec: number | null = timeline.length > 0 ? timeline[safeIndex] : null;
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

  const preloadNextFrame = useRef((nextTimeSec: number) => {
    const entry = layer.wmsLayers[0];
    if (!entry) return;
    try {
      const image = new Image();
      image.src = buildWmsGetMapUrl({
        wmsLayer: entry.layer,
        style: entry.style,
        bbox3857: layer.region === 'deutschland' ? germanyBbox3857() : europeBbox3857(),
        width: 512,
        height: 512,
        timeSec: nextTimeSec,
      });
    } catch {
      // Vorladen ist Best-effort; Fehler ignorieren.
    }
  });
  // Aktuelle Layer-Konfiguration für den Preload bereitstellen.
  useEffect(() => {
    preloadNextFrame.current = (nextTimeSec: number) => {
      const entry = layer.wmsLayers[0];
      if (!entry) return;
      try {
        const image = new Image();
        image.src = buildWmsGetMapUrl({
          wmsLayer: entry.layer,
          style: entry.style,
          bbox3857: layer.region === 'deutschland' ? germanyBbox3857() : europeBbox3857(),
          width: 512,
          height: 512,
          timeSec: nextTimeSec,
        });
      } catch {
        // Vorladen ist Best-effort; Fehler ignorieren.
      }
    };
  }, [layer]);

  // Wiedergabe: Intervall nur bei playing, ohne reducedMotion und >1 Frame.
  useEffect(() => {
    if (!playing || reducedMotion || timeline.length <= 1) return;
    const intervalMs = layer.stepMinutes === 5 ? 500 : 1000;
    const id = window.setInterval(() => {
      if (safeIndex >= timeline.length - 1) {
        setPlaying(false);
        return;
      }
      const nextTime = timeline[safeIndex + 1];
      if (nextTime !== undefined) preloadNextFrame.current(nextTime);
      setFrameIndex(safeIndex + 1);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [playing, reducedMotion, timeline, layer, safeIndex]);

  if (!layerIsValid) {
    return <Navigate to="/karte/lage" replace />;
  }

  const sourceLine =
    frameTimeSec !== null
      ? `DWD ICON-EU · ${layer.title} · ${formatDateTime(frameTimeSec, timezone, settings.hour12)}`
      : `DWD ICON-EU · ${layer.title} · Aktueller Stand`;

  return (
    <div>
      <Link to="/">Zurück zum Wetter</Link>
      <h1>Großes Wetterbild</h1>
      <LayerChips current={layer.id} onSelect={(id) => navigate(`/karte/${id}`)} />
      <Legend layer={layer} />

      {isLoading && layer.stepMinutes !== 0 && <p>Zeitschritte werden geladen …</p>}
      {error && (
        <div>
          <p role="alert">Layer derzeit nicht verfügbar</p>
          <button type="button" onClick={() => refetch()}>
            Erneut versuchen
          </button>
        </div>
      )}
      {layer.stepMinutes === 0 && <p>Aktueller Stand</p>}

      {!online && <p role="status">Karte ist offline nicht verfügbar.</p>}

      <div className="map-container">
        {!webglSupported || layerError ? (
          <MapFallback layer={layer} frameTimeSec={frameTimeSec} />
        ) : (
          <Suspense fallback={<p>Karte wird geladen …</p>}>
            <BigPictureMap
              layer={layer}
              frameTimeSec={frameTimeSec}
              place={place}
              dark={dark}
              onLayerError={(message) => setLayerError(message)}
            />
          </Suspense>
        )}
      </div>

      {timeline.length > 0 && (
        <Timeline
          times={timeline}
          index={safeIndex}
          playing={playing}
          reducedMotion={reducedMotion}
          timezone={timezone}
          hour12={settings.hour12}
          onIndexChange={setFrameIndex}
          onTogglePlay={() => {
            if (reducedMotion || timeline.length <= 1) return;
            setPlaying((value) => !value);
          }}
          onNow={() => {
            const index = nearestFrameIndex(timeline, Date.now());
            if (index >= 0) setFrameIndex(index);
          }}
        />
      )}

      <p>{sourceLine}</p>
      <p>
        <a href="https://www.openstreetmap.org/copyright">
          OpenFreeMap © OpenMapTiles · Data from OpenStreetMap
        </a>
      </p>
      <p>
        <a href="https://www.dwd.de/DE/leistungen/opendata/opendata_node.html">
          Kartendaten: Deutscher Wetterdienst (DWD), CC BY 4.0
        </a>
      </p>
      <p>Kartenkacheln werden nicht offline gespeichert.</p>
    </div>
  );
}

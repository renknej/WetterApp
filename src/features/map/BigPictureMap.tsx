/**
 * BigPictureMap – Radarkarte mit MapLibre (nur hier dynamisch geladen).
 *
 * Basiskarte: farbiger OpenFreeMap-Style (`liberty`/`dark`). Radar:
 * RainViewer als Rasterquelle mit `{z}/{x}/{y}`-Template; ein Frame-Wechsel
 * aktualisiert die Quelle per `setTiles`, ohne die Karte neu zu erzeugen.
 */

import 'maplibre-gl/dist/maplibre-gl.css';
import './BigPictureMap.css';
// MapLibre GL JS v6 lädt seinen Worker standardmäßig relativ zur eigenen
// Modul-URL (`./maplibre-gl-worker.mjs`). Im Vite-Build existiert diese Datei
// nicht; deshalb den Worker explizit bündeln und seine URL setzen.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

import { useEffect, useRef, useState } from 'react';
import { buildRainViewerTileTemplate } from '../../api/endpoints';
import { fetchBasemapStyle } from './mapStyle';
import { supportsWebGL2 } from './webgl';

export interface BigPictureMapProps {
  host: string;
  /** Pfad des aktuellen Radar-Frames; `null` → nur Basiskarte ohne Radar. */
  path: string | null;
  place: { name: string; latitude: number; longitude: number };
  dark: boolean;
  onLayerError?: (message: string) => void;
  onReady?: () => void;
}

type MapLibreModule = typeof import('maplibre-gl');
type MapInstance = InstanceType<MapLibreModule['Map']>;
type SourceLike = { setTiles?: (urls: string[]) => void };

const RADAR_SOURCE_ID = 'rainviewer-radar';
const RADAR_LAYER_ID = 'rainviewer-radar-layer';
const RADAR_MAXZOOM = 10;

export default function BigPictureMap({
  host,
  path,
  place,
  dark,
  onLayerError,
  onReady,
}: BigPictureMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const radarAddedRef = useRef(false);
  const readyRef = useRef(false);
  const pathRef = useRef(path);
  const errorReportedRef = useRef(false);
  const propsRef = useRef({ host, dark, place, onLayerError, onReady });
  // Fehlgeschlagener Init-Lauf je (Host, Theme): Hinweis nur für den aktuellen Lauf.
  const [failedRunKey, setFailedRunKey] = useState<string | null>(null);
  const runKey = `${host}:${dark}`;
  const initFailed = failedRunKey === runKey;

  // Aktuelle Props für die asynchronen Callbacks (kein Ref-Zugriff im Render).
  useEffect(() => {
    pathRef.current = path;
    propsRef.current = { host, dark, place, onLayerError, onReady };
  });

  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();
    readyRef.current = false;
    radarAddedRef.current = false;
    errorReportedRef.current = false;
    const currentHost = propsRef.current.host;
    const currentDark = propsRef.current.dark;

    const failInit = (): void => {
      if (cancelled) return;
      setFailedRunKey(runKey);
    };

    const init = async (): Promise<void> => {
      if (!supportsWebGL2()) {
        failInit();
        return;
      }
      // prettier-ignore
      const maplibregl = await import("maplibre-gl");
      if (cancelled) return;
      maplibregl.setWorkerUrl(maplibreWorkerUrl);
      const style = await fetchBasemapStyle(currentDark, abortController.signal);
      if (cancelled) return;
      if (!containerRef.current) {
        failInit();
        return;
      }

      const map = new maplibregl.Map({
        container: containerRef.current,
        style,
        center: [10.5, 50.5],
        zoom: 3.6,
        attributionControl: { compact: false },
      });
      if (cancelled) {
        map.remove();
        return;
      }
      mapRef.current = map;

      map.on('error', () => {
        if (!errorReportedRef.current) {
          errorReportedRef.current = true;
          propsRef.current.onLayerError?.('Radar derzeit nicht verfügbar');
        }
      });

      const addRadar = (): void => {
        if (cancelled || radarAddedRef.current || !mapRef.current) return;
        const currentPath = pathRef.current;
        if (currentPath) {
          try {
            map.addSource(RADAR_SOURCE_ID, {
              type: 'raster',
              tiles: [buildRainViewerTileTemplate(currentHost, currentPath)],
              tileSize: 256,
              maxzoom: RADAR_MAXZOOM,
            });
            map.addLayer({
              id: RADAR_LAYER_ID,
              type: 'raster',
              source: RADAR_SOURCE_ID,
              paint: {
                'raster-opacity': 0.75,
                'raster-fade-duration': 300,
              },
            });
            radarAddedRef.current = true;
          } catch {
            failInit();
            return;
          }
        }

        // Marker nur, wenn der Ort gültige Koordinaten hat; ein Marker-
        // Fehler darf die bereits gebaute Karte nicht zum Absturz bringen.
        try {
          const { latitude, longitude } = propsRef.current.place ?? {
            latitude: NaN,
            longitude: NaN,
          };
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            const element = document.createElement('div');
            element.setAttribute('aria-label', propsRef.current.place?.name ?? 'Standort');
            element.style.width = '14px';
            element.style.height = '14px';
            element.style.borderRadius = '50%';
            element.style.backgroundColor = 'var(--paper)';
            element.style.border = '2px solid var(--ink)';
            new maplibregl.Marker({ element }).setLngLat([longitude, latitude]).addTo(map);
          }
        } catch {
          // Marker ist optional – Karte bleibt nutzbar.
        }
        readyRef.current = true;
        propsRef.current.onReady?.();
      };

      if (
        typeof (map as unknown as { loaded?: () => boolean }).loaded === 'function' &&
        (map as unknown as { loaded: () => boolean }).loaded()
      ) {
        addRadar();
      } else {
        map.once('load', addRadar);
      }
    };

    init().catch(() => {
      failInit();
    });

    return () => {
      cancelled = true;
      abortController.abort();
      readyRef.current = false;
      radarAddedRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Nur bei Host-/Themenwechsel neu initialisieren; `path` wird über
    // pathRef bzw. den separaten setTiles-Effekt gehandhabt.
  }, [host, dark, runKey]);

  // Frame-Wechsel: Radar-Quelle mit neuem `path` aktualisieren, ohne die
  // Karte neu zu bauen.
  useEffect(() => {
    if (!readyRef.current || !mapRef.current || !radarAddedRef.current) return;
    if (!path) return;
    const source = mapRef.current.getSource(RADAR_SOURCE_ID) as unknown as SourceLike | undefined;
    if (source && typeof source.setTiles === 'function') {
      source.setTiles([buildRainViewerTileTemplate(host, path)]);
    }
  }, [path, host]);

  return (
    <div
      data-testid="big-picture-map"
      ref={containerRef}
      role="region"
      aria-label="Wetterkarte"
      className="big-picture-map"
      style={{ minHeight: '400px', width: '100%', position: 'relative' }}
    >
      {initFailed ? (
        <p role="alert" style={{ padding: '16px' }}>
          Karte konnte nicht geladen werden.
        </p>
      ) : null}
    </div>
  );
}

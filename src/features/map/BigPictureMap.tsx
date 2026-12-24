/**
 * BigPictureMap – Wetterlage-Karte mit MapLibre (nur hier dynamisch geladen).
 *
 * Basiskarte: OpenFreeMap-Style, monochrom gefärbt. Wetter-Layer: DWD-WMS
 * als Rasterquellen mit `{bbox-epsg-3857}`-Platzhalter und `time` aus
 * `frameTimeSec`; Zeitwechsel aktualisiert die Quellen per `setTiles`,
 * ohne die Karte neu zu erzeugen.
 */

import 'maplibre-gl/dist/maplibre-gl.css';
import './BigPictureMap.css';
// MapLibre GL JS v6 lädt seinen Worker standardmäßig relativ zur eigenen
// Modul-URL (`./maplibre-gl-worker.mjs`). Im Vite-Build existiert diese Datei
// nicht; deshalb den Worker explizit bündeln und seine URL setzen.
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

import { useEffect, useRef, useState } from 'react';
import type { MapLayer } from './layers';
import { fetchBasemapStyle } from './mapStyle';
import { buildWmsGetMapUrl } from './wms';
import { supportsWebGL2 } from './webgl';

export interface BigPictureMapProps {
  layer: MapLayer;
  frameTimeSec: number | null;
  place: { name: string; latitude: number; longitude: number };
  dark: boolean;
  onLayerError?: (message: string) => void;
  onReady?: () => void;
}

type MapLibreModule = typeof import('maplibre-gl');
type MapInstance = InstanceType<MapLibreModule['Map']>;
type SourceLike = { setTiles?: (urls: string[]) => void };

interface WmsSourceEntry {
  id: string;
  wmsLayer: string;
  style: string;
}

function buildWmsTileUrl(
  entry: { wmsLayer: string; style: string },
  timeSec: number | null,
): string {
  // Platzhalter-BBox: MapLibre ersetzt `{bbox-epsg-3857}` pro Tile.
  const base = buildWmsGetMapUrl({
    wmsLayer: entry.wmsLayer,
    style: entry.style,
    bbox3857: [0, 0, 1, 1],
    width: 512,
    height: 512,
    timeSec: timeSec ?? undefined,
  });
  return base.replace(/([?&])bbox=[^&]*/, '$1bbox={bbox-epsg-3857}');
}

export default function BigPictureMap({
  layer,
  frameTimeSec,
  place,
  dark,
  onLayerError,
  onReady,
}: BigPictureMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapInstance | null>(null);
  const wmsSourcesRef = useRef<WmsSourceEntry[]>([]);
  const readyRef = useRef(false);
  const frameTimeRef = useRef(frameTimeSec);
  const errorReportedRef = useRef(false);
  const propsRef = useRef({ layer, dark, place, onLayerError, onReady });
  // Fehlgeschlagener Init-Lauf je (Layer, Theme): Hint nur für den aktuellen Lauf.
  const [failedRunKey, setFailedRunKey] = useState<string | null>(null);
  const runKey = `${layer.id}:${dark}`;
  const initFailed = failedRunKey === runKey;

  // Aktuelle Props für die asynchronen Callbacks (kein Ref-Zugriff im Render).
  useEffect(() => {
    frameTimeRef.current = frameTimeSec;
    propsRef.current = { layer, dark, place, onLayerError, onReady };
  });

  useEffect(() => {
    let cancelled = false;
    const abortController = new AbortController();
    readyRef.current = false;
    errorReportedRef.current = false;
    const currentLayer = propsRef.current.layer;
    const currentDark = propsRef.current.dark;

    const failInit = (): void => {
      if (cancelled) return;
      setFailedRunKey(runKey);
      propsRef.current.onLayerError?.('Karte konnte nicht geladen werden.');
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
          propsRef.current.onLayerError?.('Layer derzeit nicht verfügbar');
        }
      });

      const addWmsLayers = (): void => {
        if (cancelled || readyRef.current || !mapRef.current) return;
        try {
          const entries: WmsSourceEntry[] = currentLayer.wmsLayers.map((entry, index) => ({
            id: `wms-${index}`,
            wmsLayer: entry.layer,
            style: entry.style,
          }));
          wmsSourcesRef.current = entries;
          for (const entry of entries) {
            map.addSource(entry.id, {
              type: 'raster',
              tiles: [buildWmsTileUrl(entry, frameTimeRef.current)],
              tileSize: 512,
              maxzoom: currentLayer.maxZoom,
            });
            map.addLayer({
              id: `wms-layer-${entry.id}`,
              type: 'raster',
              source: entry.id,
              paint: {
                'raster-saturation': -1,
                'raster-contrast': 0.15,
                'raster-opacity': 0.75,
              },
            });
          }
        } catch {
          failInit();
          return;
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
        addWmsLayers();
      } else {
        map.once('load', addWmsLayers);
      }
    };

    init().catch(() => {
      failInit();
    });

    return () => {
      cancelled = true;
      abortController.abort();
      readyRef.current = false;
      wmsSourcesRef.current = [];
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Nur bei Layer-/Themenwechsel neu initialisieren; frameTimeSec wird
    // über frameTimeRef bzw. den separaten setTiles-Effekt gehandhabt.
  }, [layer, dark, runKey]);

  // Zeitwechsel: Quellen mit neuer `time` aktualisieren, ohne Karte neu zu bauen.
  useEffect(() => {
    if (!readyRef.current || !mapRef.current) return;
    for (const entry of wmsSourcesRef.current) {
      const source = mapRef.current.getSource(entry.id) as unknown as SourceLike | undefined;
      if (source && typeof source.setTiles === 'function') {
        source.setTiles([buildWmsTileUrl(entry, frameTimeSec)]);
      }
    }
  }, [frameTimeSec]);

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

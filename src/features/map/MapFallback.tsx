import { useState } from 'react';

import type { MapLayer } from './layers';
import { buildWmsGetMapUrl, europeBbox3857 } from './wms';

export interface MapFallbackProps {
  layer: MapLayer;
  frameTimeSec: number | null;
}

const ATTRIBUTION_TEXT = 'Kartendaten: Deutscher Wetterdienst (DWD), CC BY 4.0';
const ATTRIBUTION_URL = 'https://www.dwd.de/DE/leistungen/opendata/opendata_node.html';

/** Sichtbare DWD-Attribution (in beiden Ansichten). */
function Attribution() {
  return (
    <p>
      <a href={ATTRIBUTION_URL} target="_blank" rel="noopener noreferrer">
        {ATTRIBUTION_TEXT}
      </a>
    </p>
  );
}

/**
 * Statischer Karten-Rückfall ohne WebGL2: Europa-taugliche Layer als
 * WMS-`GetMap`-`<img>` (monochrom gefiltert, nur erster WMS-Layer);
 * Deutschland-only-Layer mit Hinweis statt Bild.
 */
export function MapFallback({ layer, frameTimeSec }: MapFallbackProps) {
  const firstEntry = layer.wmsLayers[0];
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);

  // Layer-/Zeitwechsel: Ladezustand zurücksetzen (während des Renders,
  // damit kein veralteter Fehler/Ladezustand stehen bleibt).
  const stateKey = `${layer.id}:${frameTimeSec ?? ''}`;
  const [prevStateKey, setPrevStateKey] = useState(stateKey);
  if (prevStateKey !== stateKey) {
    setPrevStateKey(stateKey);
    setStatus('loading');
    setRetryCount(0);
  }

  if (layer.region === 'deutschland' || !firstEntry) {
    return (
      <div data-testid="map-fallback" className="map-fallback">
        <p role="note">
          Dieser Layer ist in der vereinfachten Ansicht ohne WebGL2 nicht verfügbar.
        </p>
        <p>Wählen Sie stattdessen einen Europa-Layer aus.</p>
        <Attribution />
      </div>
    );
  }

  const src = buildWmsGetMapUrl({
    wmsLayer: firstEntry.layer,
    style: firstEntry.style,
    bbox3857: europeBbox3857(),
    width: 1024,
    height: 1024,
    timeSec: frameTimeSec,
  });

  const alt =
    frameTimeSec !== null
      ? `Wetterkarte: ${layer.title} · ${new Date(frameTimeSec * 1000).toISOString()}`
      : `Wetterkarte: ${layer.title}`;

  return (
    <div data-testid="map-fallback" className="map-fallback">
      {layer.wmsLayers.length > 1 && (
        <p>Vereinfachte Ansicht: nur {firstEntry.layer} wird angezeigt.</p>
      )}
      {status === 'loading' && <p role="status">Kartenbild wird geladen …</p>}
      {status === 'error' ? (
        <div>
          <p role="alert">Kartenbild konnte nicht geladen werden.</p>
          <button
            type="button"
            onClick={() => {
              setRetryCount((count) => count + 1);
              setStatus('loading');
            }}
          >
            Erneut versuchen
          </button>
        </div>
      ) : (
        <img
          key={`map-fallback-img-${retryCount}`}
          src={src}
          alt={alt}
          style={{ width: '100%', height: 'auto', filter: 'grayscale(1) contrast(1.08)' }}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
        />
      )}
      <Attribution />
    </div>
  );
}

export default MapFallback;

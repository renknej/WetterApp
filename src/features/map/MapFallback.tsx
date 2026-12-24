export interface MapFallbackProps {
  /** Aktueller Radar-Zeitpunkt (Epoch-Sekunden) oder `null`. */
  frameTimeSec: number | null;
}

const OPENSTREETMAP_URL = 'https://www.openstreetmap.org/copyright';
const RAINVIEWER_URL = 'https://www.rainviewer.com/';

/**
 * Statischer Karten-Rückfall ohne WebGL2: Hinweis statt Karte, dazu die
 * Quellenhinweise. Das interaktive Radar-Overlay setzt WebGL2 voraus.
 */
export function MapFallback({ frameTimeSec }: MapFallbackProps) {
  return (
    <div data-testid="map-fallback" className="map-fallback">
      <p role="note">
        Die interaktive Radarkarte ist in dieser Ansicht ohne WebGL2 nicht verfügbar.
      </p>
      {frameTimeSec !== null && (
        <p>Radarstand: {new Date(frameTimeSec * 1000).toISOString()}</p>
      )}
      <p>
        <a href={OPENSTREETMAP_URL} target="_blank" rel="noopener noreferrer">
          OpenFreeMap © OpenMapTiles · Data from OpenStreetMap
        </a>
      </p>
      <p>
        <a href={RAINVIEWER_URL} target="_blank" rel="noopener noreferrer">
          Regenradar: RainViewer
        </a>
      </p>
    </div>
  );
}

export default MapFallback;

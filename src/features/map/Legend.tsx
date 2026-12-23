import './map.css';

import { useId, useState } from 'react';

import type { MapLayer } from './layers';

export interface LegendProps {
  layer: MapLayer;
}

/** Aufklappbare Legende mit monochromen Mustern (keine Farben). */
export function Legend({ layer }: LegendProps) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();

  return (
    <section className="map-legend" aria-label={`Legende: ${layer.title}`}>
      <button
        type="button"
        className="map-legend__toggle"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={() => setExpanded((value) => !value)}
      >
        Legende
      </button>
      {expanded && (
        <div className="map-legend__panel">
          {layer.monoNote && <p className="map-legend__note">{layer.monoNote}</p>}
          {layer.region === 'deutschland' && (
            <p className="map-legend__note">Nur für Deutschland verfügbar</p>
          )}
          <ul id={listId} className="map-legend__list">
            {layer.legend.map((entry) => (
              <li key={entry.label} className="map-legend__item">
                <span
                  aria-hidden="true"
                  className={`legend-pattern legend-pattern--${entry.pattern}`}
                />
                <span className="map-legend__label">{entry.label}</span>
                {entry.hint && <span className="map-legend__hint">{entry.hint}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

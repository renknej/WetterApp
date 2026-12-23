import './map.css';

import type { MapLayerId } from './layers';
import { LAYER_ORDER, LAYERS } from './layers';

export interface LayerChipsProps {
  current: MapLayerId;
  onSelect: (id: MapLayerId) => void;
}

/** Layer-Auswahl als Toggle-Buttons (aria-pressed), ohne Farbcodierung. */
export function LayerChips({ current, onSelect }: LayerChipsProps) {
  return (
    <nav aria-label="Kartenlayer" className="layer-chips">
      {LAYER_ORDER.map((id) => (
        <button
          key={id}
          type="button"
          className="layer-chip"
          aria-pressed={id === current}
          onClick={() => onSelect(id)}
        >
          {LAYERS[id].title}
          {LAYERS[id].region === 'deutschland' && (
            <span className="layer-chip__badge">Deutschland</span>
          )}
        </button>
      ))}
    </nav>
  );
}

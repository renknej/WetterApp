/**
 * Monochrome Basiskarten-Styles: OpenFreeMap-Style auf das Papier/Tinte-
 * Token-Schema reduzieren und mit 15-s-Timeout laden (Fallback bei Fehler).
 *
 * Die Hex-Werte stehen hier als Konstanten (PLAN §5.2 / tokens.css), weil
 * Canvas-Styles keine CSS-Variablen lesen können. Der Runtime-Import von
 * `maplibre-gl` wird vermieden – nur der Typ wird importiert.
 */

import type { StyleSpecification } from 'maplibre-gl';
import { mapStyleUrl } from '../../api/endpoints';

const LIGHT_TOKENS = {
  paper: '#f3f0e8',
  surface: '#faf8f2',
  ink: '#11100d',
  graphite: '#4c4a44',
  fog: '#dad5c9',
  mutedLine: '#a9a497',
} as const;

const DARK_TOKENS = {
  paper: '#11110f',
  surface: '#1a1a17',
  ink: '#f2efe6',
  graphite: '#b8b3a8',
  fog: '#2c2b27',
  mutedLine: '#5a574f',
} as const;

type Tokens = {
  paper: string;
  surface: string;
  ink: string;
  graphite: string;
  fog: string;
  mutedLine: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepCopy(value: unknown): unknown {
  // Style-JSON ist reines JSON; bei Nicht-kopierbaren Werten (z. B. zirkulär)
  // wirft der Aufrufer nicht, sondern der Aufruf wird abgefangen.
  return JSON.parse(JSON.stringify(value)) as unknown;
}

function fallbackStyle(dark: boolean): StyleSpecification {
  // Minimaler eigener Style: Papier-Hintergrund, keine Quellen.
  const raw = {
    version: 8,
    name: 'Wetter (Fallback)',
    sources: {},
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': LIGHT_TOKENS.paper },
      },
    ],
  };
  return recolorStyle(raw, dark);
}

/**
 * Färbt ein Style-JSON monochrom ein, ohne das Original zu mutieren.
 *
 * Bekannte Layer-Typen werden angepasst (background, fill, line, symbol);
 * raster- und unbekannte Layer-Typen werden unverändert durchgereicht.
 * Wirft niemals – unbekannte Strukturen bleiben wie sie sind.
 */
export function recolorStyle(style: unknown, dark: boolean): StyleSpecification {
  const tokens: Tokens = dark ? DARK_TOKENS : LIGHT_TOKENS;
  let copy: unknown;
  try {
    copy = deepCopy(style);
  } catch {
    return fallbackStyle(dark);
  }
  if (!isRecord(copy)) {
    return fallbackStyle(dark);
  }
  try {
    const layers = copy['layers'];
    if (Array.isArray(layers)) {
      for (const layer of layers) {
        if (!isRecord(layer)) continue;
        const type = layer['type'];
        if (type !== 'background' && type !== 'fill' && type !== 'line' && type !== 'symbol') {
          continue; // raster u. a.: unverändert durchreichen
        }
        if (!isRecord(layer['paint'])) {
          layer['paint'] = {};
        }
        const paint = layer['paint'] as Record<string, unknown>;
        if (type === 'background') {
          paint['background-color'] = tokens.paper;
        } else if (type === 'fill') {
          const haystack = `${String(layer['id'] ?? '')} ${String(
            layer['source-layer'] ?? '',
          )}`.toLowerCase();
          if (haystack.includes('water')) {
            paint['fill-color'] = tokens.fog;
          } else {
            paint['fill-color'] = tokens.surface;
            paint['fill-opacity'] = 0.6;
          }
        } else if (type === 'line') {
          // Grenzen dünne, gedämpfte Linien; sonstige Linien in Graphit.
          const haystack = `${String(layer['id'] ?? '')} ${String(
            layer['source-layer'] ?? '',
          )}`.toLowerCase();
          paint['line-color'] =
            haystack.includes('boundary') || haystack.includes('border')
              ? tokens.mutedLine
              : tokens.graphite;
        } else if (type === 'symbol') {
          paint['text-color'] = tokens.ink;
          paint['text-halo-color'] = tokens.paper;
        }
      }
    }
  } catch {
    // Robustheit: niemals werfen – das (bereits kopierte) Objekt zurückgeben.
  }
  return copy as StyleSpecification;
}

/**
 * Lädt den Basiskarten-Style von OpenFreeMap (15-s-Timeout) und färbt ihn
 * monochrom ein. Bei jedem Fehler wird der minimale Fallback-Style genutzt,
 * damit die Karte mit WMS-Layern trotzdem nutzbar bleibt.
 */
export async function fetchBasemapStyle(
  dark: boolean,
  signal?: AbortSignal,
): Promise<StyleSpecification> {
  const controller = new AbortController();
  const onExternalAbort = (): void => controller.abort(signal?.reason);
  if (signal?.aborted) {
    controller.abort(signal.reason);
  } else {
    signal?.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timeout = setTimeout(() => controller.abort(), 15_000);
  // Race gegen das Abort-Signal: Das 15-s-Timeout greift auch dann, wenn
  // ein fetch-Implementierung das Signal ignoriert und nie auflöst.
  const abortPromise = new Promise<never>((_resolve, reject) => {
    if (controller.signal.aborted) {
      reject(new Error('Basiskarten-Style: abgebrochen'));
    } else {
      controller.signal.addEventListener(
        'abort',
        () => reject(new Error('Basiskarten-Style: abgebrochen')),
        { once: true },
      );
    }
  });
  try {
    const response = await Promise.race([
      fetch(mapStyleUrl(), { signal: controller.signal }),
      abortPromise,
    ]);
    if (!response.ok) {
      throw new Error(`Basiskarten-Style: HTTP ${response.status}`);
    }
    const json: unknown = await response.json();
    if (!isRecord(json)) {
      throw new Error('Basiskarten-Style: ungültiges JSON');
    }
    return recolorStyle(json, dark);
  } catch {
    return fallbackStyle(dark);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

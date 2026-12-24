/**
 * Basiskarten-Style (OpenFreeMap, farbig): lädt `liberty` bzw. `dark` mit
 * 15-s-Timeout und fällt bei jedem Fehler auf einen minimalen Style mit
 * Hintergrund-Layer zurück, damit die Karte mit Radar-Overlay nutzbar bleibt.
 *
 * Die Hex-Werte stehen hier als Konstanten (PLAN §5.2 / tokens.css), weil
 * Canvas-Styles keine CSS-Variablen lesen können. Der Runtime-Import von
 * `maplibre-gl` wird vermieden – nur der Typ wird importiert.
 */

import type { StyleSpecification } from 'maplibre-gl';
import { buildMapStyleUrl } from '../../api/endpoints';

const LIGHT_BACKGROUND = '#f3f0e8';
const DARK_BACKGROUND = '#11110f';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fallbackStyle(dark: boolean): StyleSpecification {
  return {
    version: 8,
    name: 'Wetter (Fallback)',
    sources: {},
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: { 'background-color': dark ? DARK_BACKGROUND : LIGHT_BACKGROUND },
      },
    ],
  };
}

/**
 * Lädt den farbigen Basiskarten-Style von OpenFreeMap (`liberty`/`dark`)
 * mit 15-s-Timeout. Bei jedem Fehler (Netzwerk, HTTP, ungültiges JSON) wird
 * der minimale Fallback-Style genutzt.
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
  // eine fetch-Implementierung das Signal ignoriert und nie auflöst.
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
      fetch(buildMapStyleUrl(dark), { signal: controller.signal }),
      abortPromise,
    ]);
    if (!response.ok) {
      throw new Error(`Basiskarten-Style: HTTP ${response.status}`);
    }
    const json: unknown = await response.json();
    if (!isRecord(json)) {
      throw new Error('Basiskarten-Style: ungültiges JSON');
    }
    return json as StyleSpecification;
  } catch {
    return fallbackStyle(dark);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

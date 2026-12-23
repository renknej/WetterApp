/**
 * WebGL2-Verfügbarkeit für die Kartenkomponente.
 *
 * Erzeugt ein Canvas und prüft, ob ein `webgl2`-Kontext lieferbar ist.
 * In jsdom (kein echtes WebGL) wird `false` zurückgegeben; Tests können
 * `HTMLCanvasElement.prototype.getContext` mocken.
 */
export function supportsWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    return context !== null && context !== undefined;
  } catch {
    return false;
  }
}

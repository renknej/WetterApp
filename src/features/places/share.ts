import type { Place } from '../../domain/types';

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Baut den Hash-Link auf den Ort: origin + pathname + "#/ort/" + kodierte placeId. */
export function buildShareUrl(placeId: string, origin?: string, pathname?: string): string {
  const base = origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const path = pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  return `${base}${path}#/ort/${encodeURIComponent(placeId)}`;
}

/**
 * Teilt den Ort per Web Share API, falls verfügbar; sonst wird der Link
 * in die Zwischenablage kopiert. Gibt das Ergebnis als Status zurück.
 */
export async function sharePlace(place: Pick<Place, 'id' | 'name'>): Promise<ShareResult> {
  const url = buildShareUrl(place.id);

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: `Wetter – ${place.name}`, url });
      return 'shared';
    } catch (error) {
      // DOMException erbt nicht von Error – daher per Name prüfen.
      const name = (error as { name?: unknown } | null)?.name;
      if (name === 'AbortError' || name === 'NotAllowedError') {
        return 'cancelled';
      }
      return 'failed';
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(url);
      return 'copied';
    } catch {
      return 'failed';
    }
  }

  return 'failed';
}

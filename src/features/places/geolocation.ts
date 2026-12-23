import type { Place } from '../../domain/types';

export type GeolocationErrorReason = 'denied' | 'unavailable' | 'timeout' | 'unsupported';

const MESSAGES: Record<GeolocationErrorReason, string> = {
  denied: 'Standortfreigabe wurde abgelehnt.',
  unavailable: 'Standort ist derzeit nicht verfügbar.',
  timeout: 'Standortbestimmung hat zu lange gedauert.',
  unsupported: 'Standortbestimmung wird von diesem Browser nicht unterstützt.',
};

export class GeolocationError extends Error {
  readonly reason: GeolocationErrorReason;

  constructor(reason: GeolocationErrorReason) {
    super(MESSAGES[reason]);
    this.name = 'GeolocationError';
    this.reason = reason;
  }
}

function reasonFromCode(code: number): GeolocationErrorReason {
  switch (code) {
    case 1:
      return 'denied';
    case 2:
      return 'unavailable';
    case 3:
      return 'timeout';
    default:
      return 'unavailable';
  }
}

export function requestCurrentPosition(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new GeolocationError('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
      },
      (error) => {
        reject(new GeolocationError(reasonFromCode(error.code)));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });
}

export type PositionLike =
  | GeolocationPosition
  | { coords: { latitude: number; longitude: number } }
  | { latitude: number; longitude: number };

function coordsOf(position: PositionLike): { latitude: number; longitude: number } {
  if ('coords' in position) return position.coords;
  return position;
}

export function placeFromPosition(position: PositionLike): Place {
  const { latitude, longitude } = coordsOf(position);
  return {
    id: 'here',
    kind: 'current',
    name: 'Mein Standort',
    latitude,
    longitude,
    createdAt: Date.now(),
  };
}

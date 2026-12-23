import { useState } from 'react';
import type { Place } from '../../domain/types';
import { GeolocationError, placeFromPosition, requestCurrentPosition } from './geolocation';

export interface LocationButtonProps {
  onLocated: (place: Place) => void;
}

type Status =
  { kind: 'idle' } | { kind: 'loading' } | { kind: 'success' } | { kind: 'error'; message: string };

export function LocationButton({ onLocated }: LocationButtonProps) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  async function handleClick() {
    setStatus({ kind: 'loading' });
    try {
      const pos = await requestCurrentPosition();
      onLocated(placeFromPosition(pos));
      setStatus({ kind: 'success' });
    } catch (error) {
      setStatus({
        kind: 'error',
        message:
          error instanceof GeolocationError
            ? error.message
            : 'Standort ist derzeit nicht verfügbar.',
      });
    }
  }

  return (
    <div>
      <button type="button" disabled={status.kind === 'loading'} onClick={() => void handleClick()}>
        Meinen Standort verwenden
      </button>
      {status.kind === 'loading' && <p aria-live="polite">Standort wird bestimmt …</p>}
      {status.kind === 'success' && <p aria-live="polite">Standort gefunden.</p>}
      {status.kind === 'error' && <p role="alert">{status.message}</p>}
    </div>
  );
}

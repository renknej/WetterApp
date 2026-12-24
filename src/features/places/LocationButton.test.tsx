import { http, HttpResponse } from 'msw';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REVERSE_GEOCODING_BASE_URL } from '../../api/endpoints';
import { server } from '../../test/server';
import { LocationButton } from './LocationButton';

type SuccessCallback = (position: GeolocationPosition) => void;
type ErrorCallback = (error: GeolocationPositionError) => void;

function mockGeolocation(
  handler: (success: SuccessCallback, error: ErrorCallback, options?: PositionOptions) => void,
) {
  const getCurrentPosition = vi.fn(handler);
  Object.defineProperty(navigator, 'geolocation', {
    value: { getCurrentPosition },
    configurable: true,
  });
  return getCurrentPosition;
}

function fakePosition(latitude: number, longitude: number): GeolocationPosition {
  return {
    coords: {
      latitude,
      longitude,
      accuracy: 5,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed: null,
      toJSON: () => ({}),
    },
    timestamp: Date.now(),
    toJSON: () => ({}),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  // @ts-expect-error Test-Cleanup: Mock entfernen.
  delete navigator.geolocation;
});

describe('LocationButton', () => {
  it('löst beim Mount keine automatische Abfrage aus', () => {
    const getCurrentPosition = mockGeolocation(() => undefined);
    render(<LocationButton onLocated={vi.fn()} />);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('ruft bei Erfolg onLocated mit „Mein Standort“ auf', async () => {
    const getCurrentPosition = mockGeolocation((success) => {
      success(fakePosition(52.52, 13.405));
    });
    const onLocated = vi.fn();
    const user = userEvent.setup();
    render(<LocationButton onLocated={onLocated} />);
    await user.click(screen.getByRole('button', { name: 'Meinen Standort verwenden' }));
    await waitFor(() => expect(onLocated).toHaveBeenCalledTimes(1));
    expect(onLocated).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'here',
        kind: 'current',
        name: 'Mein Standort',
        latitude: 52.52,
        longitude: 13.405,
        countryCode: 'DE',
        country: 'Deutschland',
        admin1: 'Berlin',
      }),
    );
    expect(getCurrentPosition).toHaveBeenCalledWith(
      expect.any(Function),
      expect.any(Function),
      expect.objectContaining({ enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }),
    );
    expect(await screen.findByText('Standort gefunden.')).toBeInTheDocument();
  });

  it('funktioniert auch ohne Reverse-Geocoding (Best-Match-Fallback)', async () => {
    server.use(
      http.get(REVERSE_GEOCODING_BASE_URL, () => new HttpResponse(null, { status: 500 })),
    );
    mockGeolocation((success) => {
      success(fakePosition(48.85, 2.35));
    });
    const onLocated = vi.fn();
    const user = userEvent.setup();
    render(<LocationButton onLocated={onLocated} />);
    await user.click(screen.getByRole('button', { name: 'Meinen Standort verwenden' }));
    await waitFor(() => expect(onLocated).toHaveBeenCalledTimes(1));
    expect(onLocated).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'here',
        name: 'Mein Standort',
        latitude: 48.85,
        longitude: 2.35,
      }),
    );
    expect(onLocated.mock.calls[0][0].countryCode).toBeUndefined();
    expect(await screen.findByText('Standort gefunden.')).toBeInTheDocument();
  });

  it('zeigt bei Ablehnung die deutsche Meldung und bleibt nutzbar', async () => {
    mockGeolocation((_success, error) => {
      error({
        code: 1,
        message: 'denied',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    });
    const onLocated = vi.fn();
    const user = userEvent.setup();
    render(<LocationButton onLocated={onLocated} />);
    const button = screen.getByRole('button', { name: 'Meinen Standort verwenden' });
    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Standortfreigabe wurde abgelehnt.');
    expect(onLocated).not.toHaveBeenCalled();
    expect(button).toBeEnabled();
  });

  it('zeigt bei Timeout die deutsche Meldung', async () => {
    mockGeolocation((_success, error) => {
      error({
        code: 3,
        message: 'timeout',
        PERMISSION_DENIED: 1,
        POSITION_UNAVAILABLE: 2,
        TIMEOUT: 3,
      });
    });
    const user = userEvent.setup();
    render(<LocationButton onLocated={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Meinen Standort verwenden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Standortbestimmung hat zu lange gedauert.',
    );
  });
});

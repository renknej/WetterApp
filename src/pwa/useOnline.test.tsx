import { onlineManager } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setupOnlineManager, subscribeOnline, useOnline } from './useOnline';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('subscribeOnline', () => {
  it('ruft den Callback bei online- und offline-Events und stoppt nach Unsubscribe', () => {
    const callback = vi.fn();
    const unsubscribe = subscribeOnline(callback);
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    expect(callback).toHaveBeenCalledTimes(2);
    unsubscribe();
    window.dispatchEvent(new Event('offline'));
    expect(callback).toHaveBeenCalledTimes(2);
  });
});

describe('setupOnlineManager', () => {
  it('setzt den Startwert, reagiert auf Events und ist idempotent', () => {
    const spy = vi.spyOn(onlineManager, 'setEventListener');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    setupOnlineManager();
    expect(onlineManager.isOnline()).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    expect(onlineManager.isOnline()).toBe(true);

    setupOnlineManager();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('useOnline', () => {
  it('liefert navigator.onLine und aktualisiert sich bei Events', () => {
    const onLineSpy = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const { result } = renderHook(() => useOnline());
    expect(result.current).toBe(true);

    act(() => {
      onLineSpy.mockReturnValue(false);
      window.dispatchEvent(new Event('offline'));
    });
    expect(result.current).toBe(false);

    act(() => {
      onLineSpy.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
    });
    expect(result.current).toBe(true);
  });
});

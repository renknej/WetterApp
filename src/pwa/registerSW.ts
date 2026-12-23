import { registerSW } from 'virtual:pwa-register';

export interface PWACallbacks {
  onNeedRefresh?: () => void;
  onOfflineReady?: () => void;
  onRegisteredSW?: (
    swScriptUrl: string,
    registration: ServiceWorkerRegistration | undefined,
  ) => void;
  onRegisterError?: (error: unknown) => void;
}

export interface PWAState {
  needRefresh: boolean;
  offlineReady: boolean;
}

let state: PWAState = { needRefresh: false, offlineReady: false };
const listeners = new Set<() => void>();
let updateSW: ((reloadPage?: boolean) => Promise<void>) | null = null;

function setState(next: Partial<PWAState>): void {
  if (
    state.needRefresh === (next.needRefresh ?? state.needRefresh) &&
    state.offlineReady === (next.offlineReady ?? state.offlineReady)
  ) {
    return;
  }
  state = { ...state, ...next };
  for (const listener of listeners) {
    listener();
  }
}

export function subscribePwaState(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function getPwaState(): PWAState {
  return state;
}

export function initPWA(callbacks: PWACallbacks = {}): void {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      notifyNeedRefresh();
      callbacks.onNeedRefresh?.();
    },
    onOfflineReady: () => {
      notifyOfflineReady();
      callbacks.onOfflineReady?.();
    },
    onRegisteredSW: (swScriptUrl, registration) => {
      callbacks.onRegisteredSW?.(swScriptUrl, registration);
    },
    onRegisterError: (error) => {
      callbacks.onRegisterError?.(error);
    },
  });
}

export function notifyNeedRefresh(): void {
  setState({ needRefresh: true });
}

export function notifyOfflineReady(): void {
  setState({ offlineReady: true });
}

export function dismissOfflineReady(): void {
  setState({ offlineReady: false });
}

export function applyUpdate(reload: boolean): void {
  if (!updateSW) {
    return;
  }
  void updateSW(reload);
  setState({ needRefresh: false });
}

import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

/** Registriert `online`/`offline` auf `window` und gibt eine Unsubscribe-Funktion zurück. */
export function subscribeOnline(callback: () => void): () => void {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

/** Aktueller Online-Status (`navigator.onLine`), SSR-Default `true`. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
}

let onlineManagerConfigured = false;

/** Verbindet den TanStack-`onlineManager` mit `subscribeOnline` (idempotent). */
export function setupOnlineManager(): void {
  if (onlineManagerConfigured) return;
  onlineManagerConfigured = true;
  onlineManager.setOnline(navigator.onLine);
  onlineManager.setEventListener((setOnline) => {
    setOnline(navigator.onLine);
    return subscribeOnline(() => setOnline(navigator.onLine));
  });
}

import { useSyncExternalStore } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallState {
  canInstall: boolean;
  installed: boolean;
}

const VISITS_KEY = 'wetter.visits.v1';
const INSTALL_HINT_DISMISSED_KEY = 'wetter.installHintDismissed.v1';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let state: InstallState = { canInstall: false, installed: false };
const listeners = new Set<() => void>();
let initialized = false;

function setState(next: Partial<InstallState>): void {
  if (
    state.canInstall === (next.canInstall ?? state.canInstall) &&
    state.installed === (next.installed ?? state.installed)
  ) {
    return;
  }
  state = { ...state, ...next };
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeInstall(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

export function getInstallSnapshot(): InstallState {
  return state;
}

function handleBeforeInstallPrompt(event: BeforeInstallPromptEvent): void {
  event.preventDefault();
  deferredPrompt = event;
  setState({ canInstall: true });
}

function handleAppInstalled(): void {
  deferredPrompt = null;
  setState({ canInstall: false, installed: true });
}

/** Registriert die `beforeinstallprompt`/`appinstalled`-Listener (idempotent). */
export function initInstallPrompt(): () => void {
  if (initialized) {
    return () => {};
  }
  initialized = true;
  const installWindow = window as typeof window & {
    addEventListener: (
      type: 'beforeinstallprompt',
      listener: (event: BeforeInstallPromptEvent) => void,
    ) => void;
    removeEventListener: (
      type: 'beforeinstallprompt',
      listener: (event: BeforeInstallPromptEvent) => void,
    ) => void;
  };
  installWindow.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);
  return () => {
    installWindow.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', handleAppInstalled);
    initialized = false;
  };
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt;
  if (!event) {
    return 'unavailable';
  }
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    return outcome;
  } catch {
    return 'unavailable';
  } finally {
    deferredPrompt = null;
    setState({ canInstall: false });
  }
}

export function isStandalone(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return true;
    }
  }
  return (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIOS(): boolean {
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
    return true;
  }
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

export function useInstall(): InstallState {
  return useSyncExternalStore(subscribeInstall, getInstallSnapshot, getInstallSnapshot);
}

let visitedThisPage = false;

function readVisitCount(): number {
  try {
    const parsed = Number.parseInt(localStorage.getItem(VISITS_KEY) ?? '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getVisitCount(): number {
  return readVisitCount();
}

/** Erhöht den Besuchsstand höchstens einmal pro Seitenaufruf und liefert ihn zurück. */
export function recordVisitOnce(): number {
  if (visitedThisPage) {
    return getVisitCount();
  }
  visitedThisPage = true;
  const next = readVisitCount() + 1;
  try {
    localStorage.setItem(VISITS_KEY, String(next));
  } catch {
    // Storage nicht verfügbar: Zähler bleibt im Speicher unverändert.
  }
  return next;
}

export function hasDismissedInstallHint(): boolean {
  try {
    return localStorage.getItem(INSTALL_HINT_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInstallHint(): void {
  try {
    localStorage.setItem(INSTALL_HINT_DISMISSED_KEY, '1');
  } catch {
    // Storage nicht verfügbar: Hinweis bleibt für diese Sitzung ausgeblendet.
  }
}

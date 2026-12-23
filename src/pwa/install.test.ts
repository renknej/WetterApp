import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type InstallModule = typeof import('./install');

async function loadInstall(): Promise<InstallModule> {
  vi.resetModules();
  localStorage.clear();
  return import('./install');
}

function createInstallEvent(outcome: 'accepted' | 'dismissed') {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const preventDefault = vi.fn();
  const event = new Event('beforeinstallprompt', { cancelable: true });
  Object.defineProperty(event, 'prompt', { value: prompt });
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome }),
  });
  Object.defineProperty(event, 'preventDefault', { value: preventDefault });
  return { event, prompt, preventDefault };
}

function stubMatchMedia(matches: boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches,
      media: '(display-mode: standalone)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }),
  );
}

function stubNavigatorProperty(key: string, value: unknown): void {
  Object.defineProperty(navigator, key, { value, configurable: true });
}

let currentUnsubscribe: (() => void) | null = null;

function initTracked(mod: InstallModule): void {
  currentUnsubscribe = mod.initInstallPrompt();
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  currentUnsubscribe?.();
  currentUnsubscribe = null;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('initInstallPrompt', () => {
  it('ist idempotent: doppelter Aufruf registriert nur einen Listener', async () => {
    const mod = await loadInstall();
    const addSpy = vi.spyOn(window, 'addEventListener');
    initTracked(mod);
    mod.initInstallPrompt();
    const beforeInstallPromptCalls = addSpy.mock.calls.filter(
      ([type]) => type === 'beforeinstallprompt',
    );
    expect(beforeInstallPromptCalls).toHaveLength(1);
  });

  it('ruft preventDefault auf, merkt das Event und setzt canInstall', async () => {
    const mod = await loadInstall();
    initTracked(mod);
    const { event, preventDefault } = createInstallEvent('accepted');
    window.dispatchEvent(event);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(mod.getInstallSnapshot()).toEqual({ canInstall: true, installed: false });
  });

  it('setzt bei appinstalled installed und räumt das Event weg', async () => {
    const mod = await loadInstall();
    initTracked(mod);
    window.dispatchEvent(createInstallEvent('accepted').event);
    window.dispatchEvent(new Event('appinstalled'));
    expect(mod.getInstallSnapshot()).toEqual({ canInstall: false, installed: true });
    await expect(mod.promptInstall()).resolves.toBe('unavailable');
  });
});

describe('promptInstall', () => {
  it('gibt "accepted" zurück und verbraucht das Event', async () => {
    const mod = await loadInstall();
    initTracked(mod);
    const { event, prompt } = createInstallEvent('accepted');
    window.dispatchEvent(event);
    await expect(mod.promptInstall()).resolves.toBe('accepted');
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(mod.getInstallSnapshot().canInstall).toBe(false);
    await expect(mod.promptInstall()).resolves.toBe('unavailable');
  });

  it('gibt "dismissed" zurück', async () => {
    const mod = await loadInstall();
    initTracked(mod);
    window.dispatchEvent(createInstallEvent('dismissed').event);
    await expect(mod.promptInstall()).resolves.toBe('dismissed');
  });

  it('gibt ohne gemerktes Event "unavailable" zurück', async () => {
    const mod = await loadInstall();
    await expect(mod.promptInstall()).resolves.toBe('unavailable');
  });

  it('gibt bei Fehler "unavailable" zurück', async () => {
    const mod = await loadInstall();
    initTracked(mod);
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.defineProperty(event, 'prompt', {
      value: vi.fn().mockRejectedValue(new Error('boom')),
    });
    Object.defineProperty(event, 'userChoice', {
      value: Promise.resolve({ outcome: 'accepted' as const }),
    });
    window.dispatchEvent(event);
    await expect(mod.promptInstall()).resolves.toBe('unavailable');
  });
});

describe('isStandalone', () => {
  it('erkennt standalone über matchMedia', async () => {
    const mod = await loadInstall();
    stubMatchMedia(true);
    expect(mod.isStandalone()).toBe(true);
    stubMatchMedia(false);
    expect(mod.isStandalone()).toBe(false);
  });

  it('erkennt standalone über navigator.standalone', async () => {
    const mod = await loadInstall();
    stubMatchMedia(false);
    stubNavigatorProperty('standalone', true);
    expect(mod.isStandalone()).toBe(true);
  });
});

describe('isIOS', () => {
  it('erkennt iPhone über den User-Agent', async () => {
    const mod = await loadInstall();
    stubNavigatorProperty('userAgent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)');
    expect(mod.isIOS()).toBe(true);
  });

  it('erkennt iPad über den User-Agent', async () => {
    const mod = await loadInstall();
    stubNavigatorProperty('userAgent', 'Mozilla/5.0 (iPad; CPU OS 17_0)');
    expect(mod.isIOS()).toBe(true);
  });

  it('erkennt iOS über MacIntel + Touch', async () => {
    const mod = await loadInstall();
    stubNavigatorProperty('userAgent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)');
    stubNavigatorProperty('platform', 'MacIntel');
    stubNavigatorProperty('maxTouchPoints', 2);
    expect(mod.isIOS()).toBe(true);
  });

  it('erkennt kein iOS für Desktop-Mac ohne Touch', async () => {
    const mod = await loadInstall();
    stubNavigatorProperty('userAgent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)');
    stubNavigatorProperty('platform', 'MacIntel');
    stubNavigatorProperty('maxTouchPoints', 0);
    expect(mod.isIOS()).toBe(false);
  });
});

describe('recordVisitOnce / getVisitCount', () => {
  it('erhöht nur einmal pro Modulinstanz', async () => {
    const mod = await loadInstall();
    expect(mod.getVisitCount()).toBe(0);
    expect(mod.recordVisitOnce()).toBe(1);
    expect(mod.recordVisitOnce()).toBe(1);
    expect(mod.getVisitCount()).toBe(1);
    expect(localStorage.getItem('wetter.visits.v1')).toBe('1');
  });
});

describe('Install-Hinweis-Zustand', () => {
  it('merkt sich das Ausblenden', async () => {
    const mod = await loadInstall();
    expect(mod.hasDismissedInstallHint()).toBe(false);
    mod.dismissInstallHint();
    expect(mod.hasDismissedInstallHint()).toBe(true);
    expect(localStorage.getItem('wetter.installHintDismissed.v1')).toBe('1');
  });
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

function stubUserAgent(userAgent: string): void {
  Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
}

function dispatchInstallPrompt(
  prompt: ReturnType<typeof vi.fn>,
  outcome: 'accepted' | 'dismissed',
) {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  Object.defineProperty(event, 'prompt', { value: prompt });
  Object.defineProperty(event, 'userChoice', {
    value: Promise.resolve({ outcome }),
  });
  window.dispatchEvent(event);
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('InstallHint', () => {
  it('zeigt nichts im standalone-Modus', async () => {
    vi.resetModules();
    localStorage.clear();
    stubMatchMedia(true);
    const { InstallHint } = await import('./InstallHint');
    render(<InstallHint />);
    expect(screen.queryByText('App installieren')).not.toBeInTheDocument();
  });

  it('zeigt die iOS-Anleitung bei iPhone-User-Agent', async () => {
    vi.resetModules();
    localStorage.clear();
    stubMatchMedia(false);
    stubUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)');
    const { InstallHint } = await import('./InstallHint');
    render(<InstallHint />);
    expect(
      screen.getByText(/Teilen-Symbol antippen → Zum Home-Bildschirm → Hinzufügen/),
    ).toBeInTheDocument();
  });

  it('zeigt den Installationsbutton nach beforeinstallprompt und meldet den Klick', async () => {
    vi.resetModules();
    localStorage.clear();
    stubMatchMedia(false);
    stubUserAgent('Mozilla/5.0 (Linux; Android 14)');
    const install = await import('../../pwa/install');
    install.initInstallPrompt();
    const prompt = vi.fn().mockResolvedValue(undefined);
    dispatchInstallPrompt(prompt, 'accepted');

    const { InstallHint } = await import('./InstallHint');
    render(<InstallHint />);
    await userEvent.click(screen.getByRole('button', { name: 'App installieren' }));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Installationsdialog geöffnet.')).toBeInTheDocument();
  });

  it('zeigt den Browsermenü-Hinweis ohne Event und ohne iOS', async () => {
    vi.resetModules();
    localStorage.clear();
    stubMatchMedia(false);
    stubUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    const { InstallHint } = await import('./InstallHint');
    render(<InstallHint />);
    expect(screen.getByText(/Über das Browsermenü installieren/)).toBeInTheDocument();
  });
});

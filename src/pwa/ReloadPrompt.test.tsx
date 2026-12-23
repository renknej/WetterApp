import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  registerSW: vi.fn(),
  updateSW: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('virtual:pwa-register', () => ({ registerSW: mocks.registerSW }));

async function loadPrompt() {
  vi.resetModules();
  localStorage.clear();
  mocks.registerSW.mockClear();
  mocks.updateSW.mockClear();
  mocks.updateSW.mockResolvedValue(undefined);
  mocks.registerSW.mockReturnValue(mocks.updateSW);
  const registerSWModule = await import('./registerSW');
  registerSWModule.initPWA();
  const { ReloadPrompt } = await import('./ReloadPrompt');
  return { registerSWModule, ReloadPrompt };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ReloadPrompt', () => {
  it('zeigt bei notifyNeedRefresh den Hinweis und blendet ihn mit "Später" ohne Reload aus', async () => {
    const { registerSWModule, ReloadPrompt } = await loadPrompt();
    render(<ReloadPrompt />);

    expect(screen.queryByText('Neue Version verfügbar')).not.toBeInTheDocument();
    act(() => {
      registerSWModule.notifyNeedRefresh();
    });
    expect(screen.getByText('Neue Version verfügbar')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Später' }));
    expect(mocks.updateSW).toHaveBeenCalledWith(false);
    expect(screen.queryByText('Neue Version verfügbar')).not.toBeInTheDocument();
  });

  it('ruft bei "Neu laden" updateSW(true) auf', async () => {
    const { registerSWModule, ReloadPrompt } = await loadPrompt();
    render(<ReloadPrompt />);
    act(() => {
      registerSWModule.notifyNeedRefresh();
    });
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(mocks.updateSW).toHaveBeenCalledWith(true);
    expect(screen.queryByText('Neue Version verfügbar')).not.toBeInTheDocument();
  });

  it('reagiert auf onNeedRefresh aus registerSW', async () => {
    const { ReloadPrompt } = await loadPrompt();
    render(<ReloadPrompt />);
    const options = mocks.registerSW.mock.calls[0]?.[0] as
      { onNeedRefresh?: () => void } | undefined;
    act(() => {
      options?.onNeedRefresh?.();
    });
    expect(screen.getByText('Neue Version verfügbar')).toBeInTheDocument();
  });

  it('zeigt den Offline-Hinweis nur einmal und merkt ihn beim Schließen', async () => {
    const { registerSWModule, ReloadPrompt } = await loadPrompt();
    render(<ReloadPrompt />);

    act(() => {
      registerSWModule.notifyOfflineReady();
    });
    expect(screen.getByText('App ist jetzt offline verfügbar.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByText('App ist jetzt offline verfügbar.')).not.toBeInTheDocument();
    expect(localStorage.getItem('wetter.offlineReadyShown.v1')).toBe('1');

    act(() => {
      registerSWModule.notifyOfflineReady();
    });
    expect(screen.queryByText('App ist jetzt offline verfügbar.')).not.toBeInTheDocument();
  });
});

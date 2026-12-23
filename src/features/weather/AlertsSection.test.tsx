import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DWD_WFS_URL } from '../../api/endpoints';
import { dwdWarningsFixture } from '../../test/fixtures';
import { server } from '../../test/server';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { AlertsSection } from './AlertsSection';

function renderSection(place: {
  id: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
  return render(createElement(AlertsSection, { place, settings: DEFAULT_SETTINGS }), { wrapper });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AlertsSection', () => {
  it('zeigt aktive Warnung mit Schwere-Muster, Vorabinformation, Details und Gültigkeit', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-22T12:00:00Z'));

    renderSection({
      id: 'alerts-berlin',
      latitude: 52.52,
      longitude: 13.405,
      timezone: 'Europe/Berlin',
    });

    expect(await screen.findByRole('heading', { name: 'Amtliche Warnungen' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Windböen' })).toBeInTheDocument();
    expect(screen.getByText('Vorabinformation')).toBeInTheDocument();
    expect(screen.getByText('Schweregrad: Schwer')).toBeInTheDocument();
    expect(
      screen.getByText('Gültig von 22.12.2026, 09:00 bis 22.12.2026, 21:00'),
    ).toBeInTheDocument();

    const severeItem = document.querySelector('.severity-severe');
    expect(severeItem).not.toBeNull();
    expect(severeItem?.textContent).toContain('Windböen');
    expect(document.querySelector('.severity-moderate')).not.toBeNull();

    // Handlungsempfehlung als einklappbare Details, Inhalt bleibt im DOM.
    expect(screen.getAllByText('Handlungsempfehlung').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Sichere lose Gegenstände.')).toBeInTheDocument();

    const link = screen.getByRole('link', {
      name: 'Deutscher Wetterdienst (DWD), CC BY 4.0',
    });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', expect.stringContaining('dwd.de'));
  });

  it('zeigt bei leerer Liste, dass derzeit keine Warnungen vorliegen', async () => {
    server.use(
      http.get(DWD_WFS_URL, () => HttpResponse.json({ type: 'FeatureCollection', features: [] })),
    );

    renderSection({ id: 'alerts-empty', latitude: 52.52, longitude: 13.405 });

    expect(await screen.findByText('Derzeit keine amtlichen Warnungen.')).toBeInTheDocument();
  });

  it('zeigt bei Fehler „Erneut versuchen“ und lädt danach erfolgreich', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-22T12:00:00Z'));
    const user = userEvent.setup();
    server.use(http.get(DWD_WFS_URL, () => new HttpResponse(null, { status: 500 })));

    renderSection({ id: 'alerts-error', latitude: 52.52, longitude: 13.405 });

    expect(await screen.findByText('Warnungen konnten nicht geladen werden.')).toBeInTheDocument();

    server.use(http.get(DWD_WFS_URL, () => HttpResponse.json(dwdWarningsFixture)));
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    expect(await screen.findByText('Windböen')).toBeInTheDocument();
  });

  it('zeigt außerhalb Deutschlands nur den Deutschland-Hinweis und löst keinen Request aus', async () => {
    let wfsCalls = 0;
    server.use(
      http.get(DWD_WFS_URL, () => {
        wfsCalls += 1;
        return HttpResponse.json(dwdWarningsFixture);
      }),
    );

    renderSection({ id: 'alerts-paris', latitude: 48.8566, longitude: 2.3522 });

    expect(
      await screen.findByText('Amtliche DWD-Warnungen sind nur für Deutschland verfügbar.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Windböen')).not.toBeInTheDocument();
    expect(wfsCalls).toBe(0);
  });
});

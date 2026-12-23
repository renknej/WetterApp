import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppLayout } from './AppLayout';

function renderAt(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<h1>Wetter</h1>} />
          <Route path="karte" element={<h1>Karte</h1>} />
          <Route path="orte" element={<h1>Orte</h1>} />
          <Route path="einstellungen" element={<h1>Einstellungen</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppLayout', () => {
  it('zeigt Skip-Link und die vier Navigationslinks mit korrekten hrefs', () => {
    renderAt('/');

    const skipLink = screen.getByRole('link', { name: 'Zum Inhalt springen' });
    expect(skipLink).toHaveAttribute('href', '#hauptinhalt');

    const main = document.querySelector('main#hauptinhalt');
    expect(main).not.toBeNull();
    expect(main).toHaveAttribute('tabindex', '-1');

    expect(screen.getByRole('navigation', { name: 'Hauptnavigation' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wetter' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Karte' })).toHaveAttribute('href', '/karte');
    expect(screen.getByRole('link', { name: 'Orte' })).toHaveAttribute('href', '/orte');
    expect(screen.getByRole('link', { name: 'Einstellungen' })).toHaveAttribute(
      'href',
      '/einstellungen',
    );
  });

  it('markiert nur den aktiven Link mit aria-current', () => {
    renderAt('/');

    expect(screen.getByRole('link', { name: 'Wetter' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Karte' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Orte' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Einstellungen' })).not.toHaveAttribute('aria-current');
  });

  it('rendert die Orte-Seite und aktualisiert aria-current nach Klick auf "Orte"', async () => {
    const user = userEvent.setup();
    renderAt('/');

    await user.click(screen.getByRole('link', { name: 'Orte' }));

    expect(await screen.findByRole('heading', { name: 'Orte' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Orte' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Wetter' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Karte' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Einstellungen' })).not.toHaveAttribute('aria-current');
  });

  it('hat genau eine main-Landmarke und ein h1, wenn die Seite ein div rendert', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route
              index
              element={
                <div>
                  <h1>Wetter</h1>
                </div>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('markiert nur "Wetter" auf der Startroute als aktiv', () => {
    renderAt('/karte');

    expect(screen.getByRole('link', { name: 'Karte' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Wetter' })).not.toHaveAttribute('aria-current');
  });
});

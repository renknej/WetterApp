import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createQueryClient } from '../api/queries';
import { routes } from './router';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

function renderRouter(initialPath: string) {
  const client: QueryClient = createQueryClient();
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] });
  render(createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })));
  return { router };
}

describe('Router', () => {
  it('leitet unbekannte Orte zum Einstieg um', async () => {
    renderRouter('/ort/unbekannt');
    expect(await screen.findByRole('heading', { name: 'Wetter' })).toBeInTheDocument();
  });

  it('zeigt auf /karte die Karten-Seite', async () => {
    renderRouter('/karte');
    expect(await screen.findByRole('heading', { name: 'Großes Wetterbild' })).toBeInTheDocument();
  });

  it('zeigt auf /orte die Ortsverwaltung', async () => {
    renderRouter('/orte');
    expect(await screen.findByRole('heading', { name: 'Orte' })).toBeInTheDocument();
    expect(screen.getByText('Noch keine Orte gespeichert.')).toBeInTheDocument();
  });

  it('leitet unbekannte Pfade zu / um', async () => {
    renderRouter('/gibt-es-nicht');
    expect(await screen.findByRole('heading', { name: 'Wetter' })).toBeInTheDocument();
  });
});

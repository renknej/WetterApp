import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter, RouterProvider, createMemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { createQueryClient } from '../../api/queries';
import { routes } from '../../app/router';
import { InfoPage } from './InfoPage';

beforeEach(() => {
  localStorage.clear();
});

describe('InfoPage', () => {
  it('zeigt Titel und alle Abschnitte mit zentralen Begriffen', () => {
    render(createElement(MemoryRouter, null, createElement(InfoPage)));

    expect(
      screen.getByRole('heading', { level: 1, name: 'Unsicherheit der Vorhersage verstehen' }),
    ).toBeInTheDocument();

    for (const heading of [
      'Was ist ein Ensemble?',
      'Was bedeuten 25–75 % und 10–90 %?',
      'Warum weichen die Linien voneinander ab?',
      'Warum steht beim Regen x von n?',
      'Was das Modell nicht abbildet',
      'Grenzen',
      'Quellen',
    ]) {
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
    }

    const text = document.body.textContent ?? '';
    expect(text).toContain('51');
    expect(text).toContain('25–75 %');
    expect(text).toContain('10–90 %');
    expect(text).toContain('x von n');
    expect(text).toContain('ecmwf_ifs025');
    expect(text).toContain('0,25°');
    expect(text).toMatch(/Underdispersion|streuen oft zu wenig/);
    expect(text).toMatch(/keine Garantie/);
    expect(text).toContain('≥ 1 mm');
    expect(text).toContain('CC BY 4.0');

    const sourceLink = screen.getByRole('link', { name: /Open-Meteo/ });
    expect(sourceLink).toHaveAttribute('href', 'https://open-meteo.com/');

    const backLink = screen.getByRole('link', { name: 'Zurück zum Wetter' });
    expect(backLink).toHaveAttribute('href', '#/');
  });

  it('rendert die Route /info/unsicherheit über den App-Router', async () => {
    const client: QueryClient = createQueryClient();
    const router = createMemoryRouter(routes, { initialEntries: ['/info/unsicherheit'] });
    render(
      createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })),
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Unsicherheit der Vorhersage verstehen',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Was ist ein Ensemble?' }),
    ).toBeInTheDocument();
  });
});

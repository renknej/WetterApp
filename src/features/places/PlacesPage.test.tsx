import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createElement, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Place } from '../../domain/types';
import { PlacesPage } from './PlacesPage';
import { PLACES_STORAGE_KEY } from './placesStore';

function makePlace(overrides: Partial<Place> = {}): Place {
  return {
    id: 'geo:1',
    kind: 'search',
    name: 'Berlin',
    admin1: 'Berlin',
    country: 'Deutschland',
    latitude: 52.52,
    longitude: 13.405,
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

const berlin = makePlace();
const hamburg = makePlace({
  id: 'geo:2',
  name: 'Hamburg',
  admin1: 'Hamburg',
  latitude: 53.5511,
  longitude: 9.9937,
});
const muenchen = makePlace({
  id: 'geo:3',
  name: 'München',
  admin1: 'Bayern',
  latitude: 48.1371,
  longitude: 11.582,
});

function seed(places: Place[], activeId: string | null) {
  localStorage.setItem(PLACES_STORAGE_KEY, JSON.stringify({ places, activeId }));
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(
      QueryClientProvider,
      { client },
      createElement(MemoryRouter, { initialEntries: ['/orte'] }, children),
    );
  return render(createElement(PlacesPage), { wrapper });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('PlacesPage', () => {
  it('zeigt die gespeicherten Orte mit Markierung, Zähler und Rand-Deaktivierung', () => {
    seed([berlin, hamburg], 'geo:1');
    renderPage();
    expect(screen.getByRole('heading', { name: 'Orte' })).toBeInTheDocument();
    expect(screen.getByText('2 von 12 Orten')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Berlin');
    expect(items[0]).toHaveTextContent('Berlin, Deutschland');
    expect(items[0]).toHaveTextContent('(aktiv)');
    expect(items[1]).toHaveTextContent('Hamburg');
    expect(items[1]).not.toHaveTextContent('(aktiv)');
    expect(within(items[0]).getByRole('button', { name: /Nach oben/ })).toBeDisabled();
    expect(within(items[1]).getByRole('button', { name: /Nach unten/ })).toBeDisabled();
    expect(within(items[0]).getByRole('button', { name: /Nach unten/ })).toBeEnabled();
    expect(within(items[1]).getByRole('button', { name: /Nach oben/ })).toBeEnabled();
  });

  it('zeigt den Leerzustand ohne gespeicherte Orte', () => {
    renderPage();
    expect(screen.getByText('Noch keine Orte gespeichert.')).toBeInTheDocument();
    expect(screen.getByText('0 von 12 Orten')).toBeInTheDocument();
  });

  it('Verschieben ändert die Reihenfolge', async () => {
    seed([berlin, hamburg], 'geo:1');
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Nach unten: Berlin' }));
    await waitFor(() => {
      const items = screen.getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('Hamburg');
      expect(items[1]).toHaveTextContent('Berlin');
    });
  });

  it('Entfernen des aktiven Orts aktiviert den ersten verbleibenden', async () => {
    seed([berlin, hamburg, muenchen], 'geo:2');
    renderPage();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Entfernen: Hamburg' }));
    await waitFor(() => {
      expect(screen.queryByText('Hamburg')).not.toBeInTheDocument();
    });
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('(aktiv)');
    expect(items[0]).toHaveTextContent('Berlin');
    expect(items[1]).not.toHaveTextContent('(aktiv)');
  });

  it('zeigt den Limit-Hinweis bei 12 Orten', () => {
    const twelve: Place[] = Array.from({ length: 12 }, (_, i) =>
      makePlace({
        id: `geo:${i + 1}`,
        name: `Ort ${i + 1}`,
        latitude: 50 + i,
        longitude: 10 + i,
      }),
    );
    seed(twelve, 'geo:1');
    renderPage();
    expect(
      screen.getByText(
        'Maximal 12 Orte gespeichert. Entferne einen Ort, um einen neuen hinzuzufügen.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('12 von 12 Orten')).toBeInTheDocument();
  });
});

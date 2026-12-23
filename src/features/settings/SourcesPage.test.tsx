import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { routes } from '../../app/router';
import { version as appVersion } from '../../../package.json';
import SourcesPage from './SourcesPage';

function expectExternalLink(name: RegExp | string, href: string) {
  const links = screen.getAllByRole('link', { name });
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    expect(link).toHaveAttribute('href', href);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel') ?? '').toContain('noopener');
    expect(link.getAttribute('rel') ?? '').toContain('noreferrer');
  }
  return links[0];
}

describe('SourcesPage', () => {
  it('rendert alle Pflichtangaben', () => {
    render(<SourcesPage />);

    expect(
      screen.getByRole('heading', { name: 'Quellen, Lizenzen & Datenschutz' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Datenquellen & Lizenzen' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Modellvorhersage, keine Messung' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Datenschutz in Kurzform' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Version' })).toBeInTheDocument();
    expect(screen.getByText(`Version ${appVersion}`)).toBeInTheDocument();

    expect(screen.getAllByText(/Open-Meteo/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/CC BY 4\.0/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Deutscher Wetterdienst \(DWD\)/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/CAMS/).length).toBeGreaterThan(0);
    expect(
      screen.getByText('OpenFreeMap © OpenMapTiles · Data from OpenStreetMap'),
    ).toBeInTheDocument();
    expect(screen.getByText(/Data from OpenStreetMap/)).toBeInTheDocument();
    expect(screen.getByText(/SIL Open Font License/)).toBeInTheDocument();
    expect(screen.getByText(/keine Cookies/)).toBeInTheDocument();
    expect(screen.getByText(/kein Tracking/)).toBeInTheDocument();

    const text = document.body.textContent ?? '';
    for (const provider of [
      'DWD',
      'ECMWF',
      'NOAA',
      'CMC',
      'Météo-France',
      'JMA',
      'MET Norway',
      'CMA',
      'BOM',
      'KNMI',
      'DMI',
      'UK Met Office',
      'CC BY-SA 4.0',
      'ItaliaMeteo',
      'MeteoSwiss',
    ]) {
      expect(text).toContain(provider);
    }
    expect(text).toContain('Wetterdaten von Open-Meteo.com');
    expect(text).toContain('WFS');
    expect(text).toContain('WMS');
    expect(text).toContain('15-Minuten');
    expect(text).toContain('keine Google-Fonts');
    expect(text).toContain('public/fonts/OFL-Jost.txt');
    expect(text).toContain('Open-Meteo (Forecast, Ensemble, Geocoding, Air Quality)');
    expect(text).toContain('DWD (WFS, WMS)');
    expect(text).toContain('OpenFreeMap (Style/Tiles)');
  });

  it('prüft die externen Links (href, target _blank, rel noopener)', () => {
    render(<SourcesPage />);

    expectExternalLink('Wetterdaten von Open-Meteo.com', 'https://open-meteo.com/');
    expectExternalLink(
      'Deutscher Wetterdienst (DWD), CC BY 4.0',
      'https://www.dwd.de/DE/leistungen/opendata/opendata_node.html',
    );
    expectExternalLink(
      'OpenFreeMap © OpenMapTiles · Data from OpenStreetMap',
      'https://openfreemap.org/',
    );
    expectExternalLink('OpenStreetMap-Urheberrecht', 'https://www.openstreetmap.org/copyright');
  });

  it('rendert die Seite über die Route /info/quellen', async () => {
    const client = new QueryClient();
    const router = createMemoryRouter(routes, { initialEntries: ['/info/quellen'] });
    render(
      createElement(QueryClientProvider, { client }, createElement(RouterProvider, { router })),
    );

    expect(
      await screen.findByRole('heading', { name: 'Quellen, Lizenzen & Datenschutz' }),
    ).toBeInTheDocument();
  });

  it('ATTRIBUTIONS.md existiert und enthält die genannten Anbieter', () => {
    const content = readFileSync(join(process.cwd(), 'ATTRIBUTIONS.md'), 'utf-8');
    for (const expected of [
      'Open-Meteo',
      'CC BY 4.0',
      'CC BY-SA 4.0',
      'Deutscher Wetterdienst (DWD)',
      'CAMS',
      'Copernicus',
      'OpenFreeMap',
      'OpenMapTiles',
      'OpenStreetMap',
      'Jost',
      'SIL Open Font License',
    ]) {
      expect(content).toContain(expected);
    }
  });
});

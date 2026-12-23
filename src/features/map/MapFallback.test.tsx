import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LAYERS } from './layers';
import { europeBbox3857 } from './wms';
import { MapFallback } from './MapFallback';

const FRAME_TIME_SEC = 1735689600; // 2025-01-01T00:00:00.000Z

describe('MapFallback – Europa-Layer', () => {
  it('rendert für lage ein WMS-GetMap-Bild mit korrekten Parametern', () => {
    render(<MapFallback layer={LAYERS.lage} frameTimeSec={FRAME_TIME_SEC} />);

    const img = screen.getByRole('img');
    const url = new URL(img.getAttribute('src') ?? '');
    expect(url.searchParams.get('request')).toBe('GetMap');
    expect(url.searchParams.get('version')).toBe('1.1.1');
    expect(url.searchParams.get('layers')).toBe('dwd:Icon-eu_reg00625_fd_sl_QFF');
    expect(url.searchParams.get('styles')).toBe('icon-eu_reg00625_fd_sl_qff_isolines');
    expect(url.searchParams.get('srs')).toBe('EPSG:3857');
    expect(url.searchParams.get('width')).toBe('1024');
    expect(url.searchParams.get('height')).toBe('1024');
    expect(url.searchParams.get('time')).toBe(new Date(FRAME_TIME_SEC * 1000).toISOString());

    const bbox = (url.searchParams.get('bbox') ?? '').split(',').map(Number);
    const [minx, miny, maxx, maxy] = europeBbox3857();
    // BBox wird in der URL auf 6 Dezimalstellen formatiert.
    expect(bbox).toHaveLength(4);
    [minx, miny, maxx, maxy].forEach((expected, i) => expect(bbox[i]).toBeCloseTo(expected, 5));
    expect(bbox[0]).toBeLessThan(bbox[2]);
    expect(bbox[1]).toBeLessThan(bbox[3]);

    expect(img).toHaveAttribute('alt', expect.stringContaining(LAYERS.lage.title));
    expect(img.getAttribute('alt')).toContain(new Date(FRAME_TIME_SEC * 1000).toISOString());
    expect(img).toHaveStyle({ width: '100%', height: 'auto' });
    expect(img.style.filter).toBe('grayscale(1) contrast(1.08)');
    expect(
      screen.getByText(/Vereinfachte Ansicht: nur dwd:Icon-eu_reg00625_fd_sl_QFF/),
    ).toBeInTheDocument();
    expect(screen.getByText('Kartenbild wird geladen …')).toBeInTheDocument();
  });

  it('lässt den time-Parameter weg, wenn frameTimeSec null ist', () => {
    render(<MapFallback layer={LAYERS.lage} frameTimeSec={null} />);

    const img = screen.getByRole('img');
    const url = new URL(img.getAttribute('src') ?? '');
    expect(url.searchParams.has('time')).toBe(false);
    expect(img.getAttribute('alt')).toBe(`Wetterkarte: ${LAYERS.lage.title}`);
  });

  it('zeigt für einen Ein-Layer-Europa-Layer keinen Mehrfach-Layer-Hinweis', () => {
    render(<MapFallback layer={LAYERS.regen} frameTimeSec={null} />);
    expect(screen.queryByText(/Vereinfachte Ansicht/)).not.toBeInTheDocument();
    expect(screen.getByRole('img')).toHaveAttribute('alt', `Wetterkarte: ${LAYERS.regen.title}`);
  });

  it('zeigt nach Bildfehler einen Fehlertext und lädt per Retry neu', () => {
    render(<MapFallback layer={LAYERS.lage} frameTimeSec={FRAME_TIME_SEC} />);

    fireEvent.error(screen.getByRole('img'));

    expect(screen.getByText('Kartenbild konnte nicht geladen werden.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(screen.getByRole('img')).toBeInTheDocument();
    expect(screen.getByText('Kartenbild wird geladen …')).toBeInTheDocument();
  });

  it('zeigt die Attribution mit korrektem Link', () => {
    render(<MapFallback layer={LAYERS.lage} frameTimeSec={null} />);

    const link = screen.getByRole('link', {
      name: 'Kartendaten: Deutscher Wetterdienst (DWD), CC BY 4.0',
    });
    expect(link).toHaveAttribute(
      'href',
      'https://www.dwd.de/DE/leistungen/opendata/opendata_node.html',
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('MapFallback – Deutschland-Layer', () => {
  it.each(['radar', 'warnungen'] as const)(
    'rendert für %s kein Bild, sondern einen WebGL2-Hinweis',
    (id) => {
      render(<MapFallback layer={LAYERS[id]} frameTimeSec={null} />);

      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      const note = screen.getByRole('note');
      expect(note).toHaveTextContent(
        'Dieser Layer ist in der vereinfachten Ansicht ohne WebGL2 nicht verfügbar.',
      );
      expect(screen.getByText(/Europa-Layer/)).toBeInTheDocument();
    },
  );

  it('zeigt auch für Deutschland-Layer die Attribution', () => {
    render(<MapFallback layer={LAYERS.radar} frameTimeSec={null} />);
    expect(
      screen.getByRole('link', {
        name: 'Kartendaten: Deutscher Wetterdienst (DWD), CC BY 4.0',
      }),
    ).toBeInTheDocument();
  });
});

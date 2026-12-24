import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MapFallback } from './MapFallback';

const FRAME_TIME_SEC = 1735689600; // 2025-01-01T00:00:00.000Z

describe('MapFallback', () => {
  it('zeigt den WebGL2-Hinweis und die Quellenhinweise', () => {
    render(<MapFallback frameTimeSec={null} />);

    expect(screen.getByRole('note')).toHaveTextContent(
      'Die interaktive Radarkarte ist in dieser Ansicht ohne WebGL2 nicht verfügbar.',
    );
    expect(
      screen.getByRole('link', { name: 'OpenFreeMap © OpenMapTiles · Data from OpenStreetMap' }),
    ).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
    expect(screen.getByRole('link', { name: 'Regenradar: RainViewer' })).toHaveAttribute(
      'href',
      'https://www.rainviewer.com/',
    );
  });

  it('zeigt den Radarstand, wenn ein Zeitpunkt gesetzt ist', () => {
    render(<MapFallback frameTimeSec={FRAME_TIME_SEC} />);
    expect(
      screen.getByText(`Radarstand: ${new Date(FRAME_TIME_SEC * 1000).toISOString()}`),
    ).toBeInTheDocument();
  });

  it('zeigt keinen Radarstand, wenn frameTimeSec null ist', () => {
    render(<MapFallback frameTimeSec={null} />);
    expect(screen.queryByText(/Radarstand:/)).not.toBeInTheDocument();
  });

  it('öffnet die Quellen-Links in einem neuen Tab', () => {
    render(<MapFallback frameTimeSec={null} />);
    for (const link of screen.getAllByRole('link')) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel') ?? '').toContain('noopener');
      expect(link.getAttribute('rel') ?? '').toContain('noreferrer');
    }
  });
});

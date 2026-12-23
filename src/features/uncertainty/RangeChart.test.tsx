import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MemberBand } from '../../domain/uncertainty';
import { DailyBandBar } from './DailyBandBar';
import { RangeChart } from './RangeChart';

const band = (p50: number, spread = 3): MemberBand => ({
  p10: p50 - spread * 1.5,
  p25: p50 - spread,
  p50,
  p75: p50 + spread,
  p90: p50 + spread * 1.5,
  n: 51,
});

const POINTS = [
  { label: 'Mo', band: band(12), deterministic: 13 },
  { label: 'Di', band: band(14), deterministic: 15 },
  { label: 'Mi', band: band(16), deterministic: 17 },
];

describe('RangeChart', () => {
  it('hat role="img" mit aria-label und <title>', () => {
    const { container } = render(
      <RangeChart
        points={POINTS}
        unit="°C"
        ariaLabel="Temperaturmaxima mit Unsicherheitsbändern"
      />,
    );
    expect(
      screen.getByRole('img', { name: 'Temperaturmaxima mit Unsicherheitsbändern' }),
    ).toBeInTheDocument();
    expect(container.querySelector('title')?.textContent).toContain('Temperaturmaxima');
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('viewBox');
    expect(svg).toHaveAttribute('width', '100%');
  });

  it('zeichnet 10–90-%-Band, 25–75-%-Band, Median und gestrichelte deterministische Linie', () => {
    const { container } = render(<RangeChart points={POINTS} unit="°C" ariaLabel="Diagramm" />);
    const outer = container.querySelector('[data-role="band-p10-p90"]');
    const inner = container.querySelector('[data-role="band-p25-p75"]');
    const median = container.querySelector('[data-role="median"]');
    const deterministic = container.querySelector('[data-role="deterministic"]');
    expect(outer).not.toBeNull();
    expect(inner).not.toBeNull();
    expect(median).not.toBeNull();
    expect(deterministic).not.toBeNull();
    expect(outer).toHaveAttribute('fill', 'var(--fog)');
    expect(inner).toHaveAttribute('fill', 'var(--muted-line)');
    expect(median).toHaveAttribute('stroke', 'var(--ink)');
    expect(deterministic).toHaveAttribute('stroke', 'var(--graphite)');
    expect(deterministic).toHaveAttribute('stroke-dasharray', '3 3');
    for (const el of [outer, inner, median, deterministic]) {
      expect(el?.getAttribute('d')).not.toContain('NaN');
      expect(el?.getAttribute('d')).not.toContain('Infinity');
    }
    // X-Labels vorhanden
    expect(screen.getByText('Mo')).toBeInTheDocument();
    expect(screen.getByText('Mi')).toBeInTheDocument();
  });

  it('lässt Punkte mit band null aus, ohne NaN/Infinity im DOM', () => {
    const points = [
      { label: 'Mo', band: band(12), deterministic: 13 },
      { label: 'Di', band: null, deterministic: null },
      { label: 'Mi', band: band(16), deterministic: 17 },
    ];
    const { container } = render(<RangeChart points={points} unit="°C" ariaLabel="Diagramm" />);
    expect(container.innerHTML).not.toContain('NaN');
    expect(container.innerHTML).not.toContain('Infinity');
    // Die Flächen/Linien sind unterbrochen: je zwei Segmente statt eines durchgehenden Pfads
    const outer = container.querySelector('[data-role="band-p10-p90"]')?.getAttribute('d') ?? '';
    expect(outer.match(/M/g)).toHaveLength(2);
    const median = container.querySelector('[data-role="median"]')?.getAttribute('d') ?? '';
    expect(median.match(/M/g)).toHaveLength(2);
  });

  it('zeichnet deterministische Werte null nicht als 0', () => {
    const points = [
      { label: 'Mo', band: band(12), deterministic: null },
      { label: 'Di', band: band(14), deterministic: 15 },
      { label: 'Mi', band: band(16), deterministic: null },
    ];
    const { container } = render(<RangeChart points={points} unit="°C" ariaLabel="Diagramm" />);
    const deterministic = container.querySelector('[data-role="deterministic"]');
    expect(deterministic).not.toBeNull();
    // Nur ein Segment für den einen gültigen deterministischen Wert
    expect(deterministic?.getAttribute('d')?.match(/M/g)).toHaveLength(1);
  });

  it('zeichnet ohne deterministische Werte keine deterministische Linie', () => {
    const points = POINTS.map((point) => ({ ...point, deterministic: null }));
    const { container } = render(<RangeChart points={points} unit="°C" ariaLabel="Diagramm" />);
    expect(container.querySelector('[data-role="deterministic"]')).toBeNull();
    expect(container.querySelector('[data-role="band-p10-p90"]')).not.toBeNull();
  });

  it('rendert bei leeren Punkten ein Diagramm ohne NaN', () => {
    const { container } = render(<RangeChart points={[]} unit="°C" ariaLabel="Keine Daten" />);
    expect(screen.getByRole('img', { name: 'Keine Daten' })).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('NaN');
  });
});

describe('DailyBandBar', () => {
  it('zeigt Textalternative mit gerundeten Werten', () => {
    render(
      <DailyBandBar
        band={{ p10: 10.4, p25: 12.2, p50: 13.6, p75: 14.8, p90: 16.6, n: 51 }}
        min={8}
        max={20}
        unit="°C"
        label="Höchsttemperatur"
      />,
    );
    const img = screen.getByRole('img');
    expect(img).toHaveAccessibleName(
      expect.stringContaining('25–75 %: 12 bis 15 °C · 10–90 %: 10 bis 17 °C'),
    );
  });

  it('zeichnet Ausläufer, Balken und Median-Punkt', () => {
    const { container } = render(
      <DailyBandBar band={band(14)} min={8} max={20} unit="°C" label="Höchsttemperatur" />,
    );
    expect(container.querySelector('[data-role="band-p10-p90"]')).not.toBeNull();
    expect(container.querySelector('[data-role="band-p25-p75"]')).not.toBeNull();
    expect(container.querySelector('[data-role="median"]')).not.toBeNull();
    expect(container.innerHTML).not.toContain('NaN');
  });

  it('zeigt bei band null keine Zahlenbänder', () => {
    const { container } = render(
      <DailyBandBar band={null} min={8} max={20} unit="°C" label="Höchsttemperatur" />,
    );
    expect(screen.getByText('Unsicherheit nicht verfügbar')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('25–75 %');
    expect(container.innerHTML).not.toContain('10–90 %');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});

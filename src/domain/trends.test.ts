import { describe, expect, it } from 'vitest';
import { pressureTrend, uvCategory } from './trends';

const T0 = 1_700_000_000;
const HOUR = 3600;

describe('pressureTrend', () => {
  it('meldet steigend, wenn der Druck um mehr als 0.3 hPa zugenommen hat', () => {
    const result = pressureTrend([{ time: T0 - 3 * HOUR, pressure_msl: 1010 }], 1010.4, T0);
    expect(result.label).toBe('steigend');
    expect(result.delta).toBeCloseTo(0.4);
  });

  it('meldet fallend, wenn der Druck um mehr als 0.3 hPa abgenommen hat', () => {
    const result = pressureTrend([{ time: T0 - 3 * HOUR, pressure_msl: 1010 }], 1009.6, T0);
    expect(result.label).toBe('fallend');
    expect(result.delta).toBeCloseTo(-0.4);
  });

  it('meldet stabil innerhalb der Schwelle (±0.3 hPa)', () => {
    const up = pressureTrend([{ time: T0 - 3 * HOUR, pressure_msl: 1010 }], 1010.3, T0);
    expect(up.label).toBe('stabil');
    expect(up.delta).toBeCloseTo(0.3);
    const down = pressureTrend([{ time: T0 - 3 * HOUR, pressure_msl: 1010 }], 1009.7, T0);
    expect(down.label).toBe('stabil');
    expect(down.delta).toBeCloseTo(-0.3);
  });

  it('wählt den Stundenwert, der dem Zielzeitpunkt am nächsten liegt', () => {
    const result = pressureTrend(
      [
        { time: T0 - 3 * HOUR - 30 * 60, pressure_msl: 1000 },
        { time: T0 - 3 * HOUR - 10 * 60, pressure_msl: 1010 },
      ],
      1010.5,
      T0,
    );
    expect(result.label).toBe('steigend');
    expect(result.delta).toBeCloseTo(0.5);
  });

  it('akzeptiert Werte innerhalb von ±45 Minuten Toleranz', () => {
    const result = pressureTrend(
      [{ time: T0 - 3 * HOUR + 45 * 60, pressure_msl: 1010 }],
      1010.2,
      T0,
    );
    expect(result.label).toBe('stabil');
    expect(result.delta).toBeCloseTo(0.2);
  });

  it('liefert unbekannt, wenn kein Wert in der Toleranz liegt', () => {
    expect(
      pressureTrend([{ time: T0 - 3 * HOUR - 46 * 60, pressure_msl: 1010 }], 1010.2, T0),
    ).toEqual({ delta: null, label: 'unbekannt' });
    expect(pressureTrend([], 1010.2, T0)).toEqual({ delta: null, label: 'unbekannt' });
  });

  it('überspringt null-Werte', () => {
    const result = pressureTrend(
      [
        { time: T0 - 3 * HOUR, pressure_msl: null },
        { time: T0 - 3 * HOUR - 30 * 60, pressure_msl: 1010 },
      ],
      1010.1,
      T0,
    );
    expect(result.label).toBe('stabil');
    expect(result.delta).toBeCloseTo(0.1);
  });
});

describe('uvCategory', () => {
  it.each([
    [0, 'niedrig'],
    [2, 'niedrig'],
    [3, 'mäßig'],
    [5, 'mäßig'],
    [6, 'hoch'],
    [7, 'hoch'],
    [8, 'sehr hoch'],
    [10, 'sehr hoch'],
    [11, 'extrem'],
    [15, 'extrem'],
  ] as const)('ordnet UV-Index %i als %s ein', (index, expected) => {
    expect(uvCategory(index)).toBe(expected);
  });

  it('ordnet Werte unter 3 als niedrig ein', () => {
    expect(uvCategory(1.5)).toBe('niedrig');
  });
});

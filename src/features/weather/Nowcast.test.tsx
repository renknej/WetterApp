import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { MinutelyPoint } from '../../domain/types';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { Nowcast } from './Nowcast';

const T0 = 1767000000;

function makePoints(values: (number | null)[]): MinutelyPoint[] {
  return values.map((precipitationMm, i) => ({
    time: T0 + i * 15 * 60,
    precipitationMm,
    weatherCode: 3,
  }));
}

describe('Nowcast', () => {
  it('zeigt bei trockenem Verlauf die trockene Aussage und 8 Balken', () => {
    render(
      <Nowcast
        points={makePoints([0, 0.05, 0, 0, 0.02, 0, 0, 0])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(
      screen.getByText('In den nächsten 2 Stunden kein Niederschlag erwartet.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText('Nowcast (15-Minuten-Modell)')).toBeInTheDocument();
    expect(screen.queryByText(/0,0 mm/)).not.toBeInTheDocument();
  });

  it('zeigt starts mit anschließendem stops', () => {
    render(
      <Nowcast
        points={makePoints([0, 0, 0.2, 0.3, 0, 0, 0, 0])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(
      screen.getByText('Niederschlag beginnt in ca. 30 Min. und zieht in ca. 60 Min. wieder ab.'),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(8);
  });

  it('zeigt starts ohne stops', () => {
    render(
      <Nowcast
        points={makePoints([0, 0, 0.2, 0.3, 0.2, 0.2, 0.2, 0.2])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(screen.getByText('Niederschlag beginnt in ca. 30 Min.')).toBeInTheDocument();
  });

  it('zeigt stops', () => {
    render(
      <Nowcast
        points={makePoints([0.2, 0.3, 0.2, 0, 0, 0, 0, 0])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(screen.getByText('Niederschlag zieht in ca. 45 Min. ab.')).toBeInTheDocument();
  });

  it('zeigt ongoing ohne stops', () => {
    render(
      <Nowcast
        points={makePoints([0.2, 0.3, 0.2, 0.4, 0.2, 0.3, 0.2, 0.2])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(screen.getByText('Niederschlag hält in den nächsten 2 Stunden an.')).toBeInTheDocument();
  });

  it('zeigt ongoing mit stops', () => {
    render(
      <Nowcast
        points={makePoints([0.2, 0.3, 0.2, 0.4, 0, 0, 0, 0])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(screen.getByText('Niederschlag zieht in ca. 60 Min. ab.')).toBeInTheDocument();
  });

  it('zeigt je Balken Zeit und mm-Wert', () => {
    render(
      <Nowcast
        points={makePoints([0.5, 0, 0, 0, 0, 0, 0, 0])}
        timezone="Europe/Berlin"
        settings={DEFAULT_SETTINGS}
      />,
    );
    expect(screen.getAllByText(/0,5 mm/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('listitem', { name: /0,5 mm/ })).toBeInTheDocument();
    expect(screen.getByText(/Spitzenwert: 0,5 mm/)).toBeInTheDocument();
  });
});

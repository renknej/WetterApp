import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LAYER_ORDER, LAYERS } from './layers';
import { LayerChips } from './LayerChips';

describe('LayerChips', () => {
  it('rendert alle 7 Layer-Buttons in LAYER_ORDER mit Titel', () => {
    render(<LayerChips current="lage" onSelect={vi.fn()} />);
    const nav = screen.getByRole('navigation', { name: 'Kartenlayer' });
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(7);
    buttons.forEach((button, i) => {
      expect(nav).toContainElement(button);
      expect(button.textContent).toContain(LAYERS[LAYER_ORDER[i]].title);
    });
  });

  it('setzt aria-pressed nur am aktiven Layer', () => {
    render(<LayerChips current="wind" onSelect={vi.fn()} />);
    for (const id of LAYER_ORDER) {
      const button = screen.getByRole('button', {
        name: (name) => name.startsWith(LAYERS[id].title),
      });
      expect(button).toHaveAttribute('aria-pressed', String(id === 'wind'));
    }
  });

  it('zeigt den Deutschland-Hinweis bei radar und warnungen, nicht bei europaweiten Layern', () => {
    render(<LayerChips current="lage" onSelect={vi.fn()} />);
    const radar = screen.getByRole('button', { name: /Radar/ });
    const warnungen = screen.getByRole('button', { name: /Warnungen/ });
    const lage = screen.getByRole('button', { name: /Wetterlage/ });
    expect(radar.textContent).toContain('Deutschland');
    expect(warnungen.textContent).toContain('Deutschland');
    expect(radar).toHaveAccessibleName(/Deutschland/);
    expect(lage.textContent).not.toContain('Deutschland');
  });

  it('ruft onSelect mit der Layer-Id beim Klick', async () => {
    const onSelect = vi.fn();
    render(<LayerChips current="lage" onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('button', { name: /Temperatur/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('temperatur');
  });
});

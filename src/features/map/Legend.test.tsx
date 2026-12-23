import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { LAYERS } from './layers';
import { Legend } from './Legend';

describe('Legend', () => {
  it('ist standardmäßig eingeklappt und zeigt keine Einträge', () => {
    render(<Legend layer={LAYERS.radar} />);
    const toggle = screen.getByRole('button', { name: 'Legende' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls');
    expect(screen.queryByText('Starke Niederschlagsintensität')).toBeNull();
  });

  it('öffnet beim Klick Einträge mit Muster-Klassen', async () => {
    render(<Legend layer={LAYERS.radar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Legende' }));
    expect(screen.getByRole('button', { name: 'Legende' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const list = document.getElementById(
      screen.getByRole('button', { name: 'Legende' }).getAttribute('aria-controls') ?? '',
    );
    expect(list).not.toBeNull();
    for (const entry of LAYERS.radar.legend) {
      const item = screen.getByText(entry.label).closest('li');
      expect(item).not.toBeNull();
      const pattern = item?.querySelector('.legend-pattern');
      expect(pattern).not.toBeNull();
      expect(pattern).toHaveClass(`legend-pattern--${entry.pattern}`);
      expect(pattern).toHaveAttribute('aria-hidden', 'true');
    }
    // Optionaler Hinweis wird angezeigt, wenn vorhanden.
    expect(screen.getByText('Nur für Deutschland verfügbar')).toBeInTheDocument();
  });

  it('zeigt monoNote, wenn vorhanden, und keinen Deutschland-Hinweis für Europa-Layer', async () => {
    render(<Legend layer={LAYERS.lage} />);
    await userEvent.click(screen.getByRole('button', { name: 'Legende' }));
    expect(screen.getByText(LAYERS.lage.monoNote ?? '')).toBeInTheDocument();
    expect(screen.queryByText('Nur für Deutschland verfügbar')).toBeNull();
  });

  it('zeigt den Deutschland-Hinweis bei radar', async () => {
    render(<Legend layer={LAYERS.radar} />);
    await userEvent.click(screen.getByRole('button', { name: 'Legende' }));
    expect(screen.getByText('Nur für Deutschland verfügbar')).toBeInTheDocument();
  });

  it('klappt beim zweiten Klick wieder ein', async () => {
    render(<Legend layer={LAYERS.wind} />);
    const toggle = screen.getByRole('button', { name: 'Legende' });
    await userEvent.click(toggle);
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Windpfeile')).toBeNull();
  });
});

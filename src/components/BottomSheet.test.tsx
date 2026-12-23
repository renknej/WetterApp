import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BottomSheet } from './BottomSheet';

function renderSheet(open: boolean, onClose: () => void = vi.fn()) {
  return render(
    <>
      <button type="button">Öffnen</button>
      <BottomSheet open={open} onClose={onClose} title="Wetterdetails">
        <p>Panelinhalt</p>
        <button type="button">Aktion</button>
      </BottomSheet>
    </>,
  );
}

describe('BottomSheet', () => {
  it('rendert geschlossen nichts', () => {
    renderSheet(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('Panelinhalt')).toBeNull();
  });

  it('zeigt offen einen Dialog mit zugänglichem Namen aus dem Titel', () => {
    renderSheet(true);
    const dialog = screen.getByRole('dialog', { name: 'Wetterdetails' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Wetterdetails')).toHaveAttribute('id');
  });

  it('ruft onClose bei Escape auf', async () => {
    const onClose = vi.fn();
    renderSheet(true, onClose);
    screen.getByRole('button', { name: 'Schließen' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ruft onClose beim Klick auf den Schließen-Button auf', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    renderSheet(true, onClose);
    await user.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ruft onClose beim Klick auf das Overlay auf, aber nicht beim Klick ins Panel', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { container } = renderSheet(true, onClose);
    await user.click(screen.getByText('Panelinhalt'));
    expect(onClose).not.toHaveBeenCalled();
    const overlay = container.querySelector('.bottom-sheet-overlay');
    expect(overlay).not.toBeNull();
    await user.click(overlay as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('legt den Fokus beim Öffnen in den Dialog', () => {
    renderSheet(true);
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).not.toBeNull();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('hält den Tab-Fokus im Panel gefangen', async () => {
    const user = userEvent.setup();
    renderSheet(true);
    const dialog = screen.getByRole('dialog');
    const closeButton = screen.getByRole('button', { name: 'Schließen' });
    const actionButton = screen.getByRole('button', { name: 'Aktion' });
    actionButton.focus();
    await user.tab();
    expect(document.activeElement).toBe(closeButton);
    await user.tab();
    expect(document.activeElement).toBe(actionButton);
    expect(dialog.contains(document.activeElement)).toBe(true);
    closeButton.focus();
    await user.keyboard('{Shift>}{Tab}{/Shift}');
    expect(document.activeElement).toBe(actionButton);
  });

  it('kehrt nach dem Schließen den Fokus zum Auslöser zurück', () => {
    const onClose = vi.fn();
    const { rerender } = renderSheet(false, onClose);
    const trigger = screen.getByRole('button', { name: 'Öffnen' });
    trigger.focus();

    rerender(
      <>
        <button type="button">Öffnen</button>
        <BottomSheet open={true} onClose={onClose} title="Wetterdetails">
          <p>Panelinhalt</p>
          <button type="button">Aktion</button>
        </BottomSheet>
      </>,
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);

    rerender(
      <>
        <button type="button">Öffnen</button>
        <BottomSheet open={false} onClose={onClose} title="Wetterdetails">
          <p>Panelinhalt</p>
          <button type="button">Aktion</button>
        </BottomSheet>
      </>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Öffnen' })).toHaveFocus();
  });
});

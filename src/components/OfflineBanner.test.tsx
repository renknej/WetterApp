import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfflineBanner } from './OfflineBanner';

afterEach(() => {
  vi.restoreAllMocks();
});

function mockOffline() {
  return vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
}

describe('OfflineBanner', () => {
  it('rendert online nichts', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    const { container } = render(
      <OfflineBanner hasData timezone="Europe/Berlin" dataUpdatedAt={1_767_000_000_000} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('zeigt offline mit Daten den formatierten Abrufzeitpunkt', () => {
    mockOffline();
    render(<OfflineBanner hasData timezone="Europe/Berlin" dataUpdatedAt={1_767_000_000_000} />);
    const banner = screen.getByRole('status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
    expect(banner.textContent).toMatch(/^Offline – Daten vom \d{1,2}\./);
  });

  it('zeigt offline ohne Daten den Hinweis auf fehlende gespeicherte Daten', () => {
    mockOffline();
    render(<OfflineBanner hasData={false} timezone="Europe/Berlin" />);
    expect(
      screen.getByText('Offline – noch keine gespeicherten Daten für diesen Ort.'),
    ).toBeInTheDocument();
  });

  it('zeigt bei variant "plain" den lokalen Speicherhinweis', () => {
    mockOffline();
    render(<OfflineBanner variant="plain" timezone="Europe/Berlin" />);
    const banner = screen.getByRole('status');
    expect(banner).toHaveAttribute('aria-live', 'polite');
    expect(banner).toHaveTextContent('Offline – Änderungen werden nur lokal gespeichert.');
  });

  it('verschwindet bei online-Event', () => {
    const onLineSpy = mockOffline();
    render(<OfflineBanner variant="plain" timezone="Europe/Berlin" />);
    expect(screen.getByRole('status')).toBeInTheDocument();

    act(() => {
      onLineSpy.mockReturnValue(true);
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

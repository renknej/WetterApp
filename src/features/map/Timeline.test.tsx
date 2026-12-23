import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { formatDateTime } from '../../domain/time';
// Explizite Extension: auf fall-insensitiven Dateisystemen könnte './Timeline'
// sonst auf timeline.ts (Zeitleisten-Berechnung) aufgelöst werden.
import { Timeline, type TimelineProps } from './Timeline.tsx';

const TIMES = [1769100000, 1769110800, 1769121600]; // 3 Zeitschritte

function renderTimeline(overrides: Partial<TimelineProps> = {}) {
  const props: TimelineProps = {
    times: TIMES,
    index: 1,
    playing: false,
    reducedMotion: false,
    timezone: 'Europe/Berlin',
    hour12: false,
    onIndexChange: vi.fn(),
    onTogglePlay: vi.fn(),
    onNow: vi.fn(),
    ...overrides,
  };
  const utils = render(<Timeline {...props} />);
  return { ...utils, props };
}

describe('Timeline', () => {
  it('zeigt die formatierte Zeit mit aria-live und am Range-Input als aria-valuetext', () => {
    renderTimeline({ index: 2 });
    const formatted = formatDateTime(TIMES[2], 'Europe/Berlin', false);
    expect(screen.getByText(formatted)).toHaveAttribute('aria-live', 'polite');
    const slider = screen.getByRole('slider', { name: 'Zeitschritt' });
    expect(slider).toHaveAttribute('aria-valuetext', formatted);
    expect(slider).toHaveAttribute('min', '0');
    expect(slider).toHaveAttribute('max', '2');
    expect(slider).toHaveAttribute('step', '1');
    expect(slider).toHaveValue('2');
  });

  it('ruft onIndexChange bei Änderung des Range-Inputs', async () => {
    const { props } = renderTimeline();
    const slider = screen.getByRole('slider', { name: 'Zeitschritt' });
    // jsdom simuliert keine Range-Tastatursteuerung; onChange direkt prüfen
    // (Pfeiltasten/Home/End bleiben im Browser nativ erhalten).
    fireEvent.change(slider, { target: { value: '2' } });
    expect(props.onIndexChange).toHaveBeenCalledWith(2);
  });

  it('deaktiviert Schritt-Buttons an den Rändern und ruft onIndexChange', async () => {
    const first = renderTimeline({ index: 0 });
    expect(screen.getByRole('button', { name: 'Vorheriger Zeitschritt' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Nächster Zeitschritt' })).not.toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Nächster Zeitschritt' }));
    expect(first.props.onIndexChange).toHaveBeenCalledWith(1);
    first.unmount();

    const last = renderTimeline({ index: 2 });
    expect(screen.getByRole('button', { name: 'Nächster Zeitschritt' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Vorheriger Zeitschritt' })).not.toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Vorheriger Zeitschritt' }));
    expect(last.props.onIndexChange).toHaveBeenCalledWith(1);
  });

  it('ruft onNow beim Klick auf „Jetzt"', async () => {
    const { props } = renderTimeline();
    await userEvent.click(screen.getByRole('button', { name: 'Jetzt' }));
    expect(props.onNow).toHaveBeenCalledTimes(1);
  });

  it('zeigt „Abspielen" bzw. „Pause" mit aria-pressed und ruft onTogglePlay', async () => {
    const playing = renderTimeline({ playing: false });
    const playButton = screen.getByRole('button', { name: 'Abspielen' });
    expect(playButton).toHaveAttribute('aria-pressed', 'false');
    expect(playButton).not.toBeDisabled();
    await userEvent.click(playButton);
    expect(playing.props.onTogglePlay).toHaveBeenCalledTimes(1);
    playing.unmount();

    renderTimeline({ playing: true });
    expect(screen.getByRole('button', { name: 'Pause' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('deaktiviert Play bei reducedMotion und bei nur einem Zeitschritt', () => {
    const reduced = renderTimeline({ reducedMotion: true });
    expect(screen.getByRole('button', { name: 'Abspielen' })).toBeDisabled();
    reduced.unmount();

    renderTimeline({ times: [TIMES[0]] });
    expect(screen.getByRole('button', { name: 'Abspielen' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Nächster Zeitschritt' })).toBeDisabled();
  });

  it('rendert bei leeren times nichts', () => {
    const { container } = renderTimeline({ times: [] });
    expect(container).toBeEmptyDOMElement();
  });
});

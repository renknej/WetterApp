import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildShareUrl, sharePlace } from './share';

const place = { id: 'geo:1/x y?ü', name: 'Berlin' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('buildShareUrl', () => {
  it('kodiert Sonderzeichen in der placeId', () => {
    expect(buildShareUrl(place.id, 'https://example.test', '/wetter/')).toBe(
      'https://example.test/wetter/#/ort/geo%3A1%2Fx%20y%3F%C3%BC',
    );
  });

  it('nutzt ohne Angaben window.location', () => {
    expect(buildShareUrl('geo:1')).toBe(
      `${window.location.origin}${window.location.pathname}#/ort/geo%3A1`,
    );
  });
});

describe('sharePlace', () => {
  it('nutzt navigator.share, wenn vorhanden, und liefert "shared"', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { share });

    await expect(sharePlace(place)).resolves.toBe('shared');
    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({
      title: 'Wetter – Berlin',
      url: `${window.location.origin}${window.location.pathname}#/ort/${encodeURIComponent(place.id)}`,
    });
  });

  it('liefert "cancelled" bei AbortError', async () => {
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(new DOMException('aborted', 'AbortError')),
    });

    await expect(sharePlace(place)).resolves.toBe('cancelled');
  });

  it('liefert "cancelled" bei NotAllowedError', async () => {
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError')),
    });

    await expect(sharePlace(place)).resolves.toBe('cancelled');
  });

  it('liefert "failed" bei anderem Fehler in navigator.share', async () => {
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(new Error('boom')),
    });

    await expect(sharePlace(place)).resolves.toBe('failed');
  });

  it('kopiert den Link, wenn kein share, aber clipboard vorhanden ist', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await expect(sharePlace(place)).resolves.toBe('copied');
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}${window.location.pathname}#/ort/${encodeURIComponent(place.id)}`,
    );
  });

  it('liefert "failed", wenn das Kopieren fehlschlägt', async () => {
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    await expect(sharePlace(place)).resolves.toBe('failed');
  });

  it('liefert "failed", wenn weder share noch clipboard vorhanden sind', async () => {
    vi.stubGlobal('navigator', {});

    await expect(sharePlace(place)).resolves.toBe('failed');
  });
});

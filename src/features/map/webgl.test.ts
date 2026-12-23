import { afterEach, describe, expect, it, vi } from 'vitest';
import { supportsWebGL2 } from './webgl';

describe('supportsWebGL2', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('liefert true, wenn ein webgl2-Kontext existiert', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as never);
    expect(supportsWebGL2()).toBe(true);
  });

  it('liefert false, wenn kein Kontext geliefert wird', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(supportsWebGL2()).toBe(false);
  });

  it('liefert false, wenn getContext wirft', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      throw new Error('kein WebGL');
    });
    expect(supportsWebGL2()).toBe(false);
  });
});

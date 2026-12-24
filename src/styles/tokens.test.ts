import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

function readStyleFile(name: string): string {
  return readFileSync(join(process.cwd(), 'src', 'styles', name), 'utf-8');
}

const HEX_PATTERN = /#[0-9a-fA-F]{3,8}\b/;

const LIGHT_HEXES = ['#FFFFFF', '#F8F9FA', '#1A1A1A', '#6C757D', '#DEE2E6', '#CCC', '#ADB5BD'];
const DARK_HEXES = ['#11110F', '#1A1A17', '#F2EFE6', '#B8B3A8', '#2C2B27', '#5A574F'];

describe('Design-Tokens', () => {
  it('tokens.css enthält alle hellen und dunklen Hex-Werte', () => {
    const tokens = readStyleFile('tokens.css');

    const normalized = tokens.toLowerCase();

    for (const hex of [...LIGHT_HEXES, ...DARK_HEXES]) {
      expect(normalized, `fehlt: ${hex}`).toContain(hex.toLowerCase());
    }
  });

  it('tokens.css definiert die Kern-Farb-Tokens', () => {
    const tokens = readStyleFile('tokens.css');

    for (const token of ['--paper', '--ink', '--fog', '--line']) {
      expect(tokens, `fehlt: ${token}`).toContain(token);
    }
  });

  it('global.css und reset.css enthalten keine Hex-Farbwerte', () => {
    for (const name of ['global.css', 'reset.css']) {
      expect(HEX_PATTERN.test(readStyleFile(name)), `${name} enthält einen Hex-Farbwert`).toBe(
        false,
      );
    }
  });

  it('global.css enthält prefers-reduced-motion und :focus-visible', () => {
    const globalCss = readStyleFile('global.css');

    expect(globalCss).toContain('prefers-reduced-motion');
    expect(globalCss).toContain(':focus-visible');
  });

  it('global.css deklariert Jost Variable selbst gehostet', () => {
    const globalCss = readStyleFile('global.css');

    expect(globalCss).toContain('@font-face');
    expect(globalCss).toContain('Jost Variable');
    expect(globalCss).toContain('../assets/fonts/jost-latin-wght.woff2');
    expect(globalCss).toContain('font-display: swap');
  });
});

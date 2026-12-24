import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

function readStyleFile(name: string): string {
  return readFileSync(join(process.cwd(), 'src', 'styles', name), 'utf-8');
}

const HEX_PATTERN = /#[0-9a-fA-F]{3,8}\b/;

const LIGHT_HEXES = [
  '#E8EAED',
  '#FFFFFF',
  '#202124',
  '#5F6368',
  '#DADCE0',
  '#BDC1C6',
  '#1A73E8',
];
const DARK_HEXES = ['#202124', '#303134', '#E8EAED', '#9AA0A6', '#3C4043', '#5F6368', '#8AB4F8'];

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

    for (const token of ['--paper', '--ink', '--fog', '--line', '--accent']) {
      expect(tokens, `fehlt: ${token}`).toContain(token);
    }
  });

  it('tokens.css definiert Hero-Verläufe je Kategorie und Tageszeit', () => {
    const tokens = readStyleFile('tokens.css');

    for (const name of ['clear', 'cloudy', 'rain', 'snow', 'thunderstorm']) {
      expect(tokens, `fehlt: --grad-${name}-day`).toContain(`--grad-${name}-day`);
      expect(tokens, `fehlt: --grad-${name}-night`).toContain(`--grad-${name}-night`);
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

  it('global.css lädt keine externe Schrift (system-ui)', () => {
    const globalCss = readStyleFile('global.css');

    expect(globalCss).not.toContain('@font-face');
    expect(globalCss).not.toContain('Jost');
  });
});

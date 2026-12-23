import { describe, expect, it } from 'vitest';
import { describeWeatherCode } from './weatherCodes';

describe('describeWeatherCode', () => {
  it.each([
    [0, 'Klar', 'clear'],
    [1, 'Überwiegend klar', 'clear'],
    [2, 'Teils wolkig', 'partly-cloudy'],
    [3, 'Bedeckt', 'cloudy'],
    [45, 'Nebel', 'fog'],
    [48, 'Nebel', 'fog'],
    [51, 'Nieselregen', 'drizzle'],
    [53, 'Nieselregen', 'drizzle'],
    [55, 'Nieselregen', 'drizzle'],
    [56, 'Gefrierender Nieselregen', 'freezing-rain'],
    [57, 'Gefrierender Nieselregen', 'freezing-rain'],
    [61, 'Regen', 'rain'],
    [63, 'Regen', 'rain'],
    [65, 'Regen', 'rain'],
    [66, 'Gefrierender Regen', 'freezing-rain'],
    [67, 'Gefrierender Regen', 'freezing-rain'],
    [71, 'Schneefall', 'snow'],
    [73, 'Schneefall', 'snow'],
    [75, 'Schneefall', 'snow'],
    [77, 'Schneegriesel', 'snow'],
    [80, 'Regenschauer', 'showers'],
    [81, 'Regenschauer', 'showers'],
    [82, 'Regenschauer', 'showers'],
    [85, 'Schneeschauer', 'showers'],
    [86, 'Schneeschauer', 'showers'],
    [95, 'Gewitter', 'thunderstorm'],
    [96, 'Gewitter mit Hagel', 'thunderstorm'],
    [99, 'Gewitter mit Hagel', 'thunderstorm'],
  ] as const)('ordnet Code %i zu', (code, label, category) => {
    expect(describeWeatherCode(code)).toEqual({ label, category, isDay: true });
  });

  it('führt isDay nur als Ergebniswert mit, ohne die Kategorie zu ändern', () => {
    expect(describeWeatherCode(0, false)).toEqual({
      label: 'Klar',
      category: 'clear',
      isDay: false,
    });
    expect(describeWeatherCode(95, false)).toEqual({
      label: 'Gewitter',
      category: 'thunderstorm',
      isDay: false,
    });
  });

  it('fällt bei unbekannten Codes auf „Wetterlage“ zurück', () => {
    expect(describeWeatherCode(4)).toEqual({
      label: 'Wetterlage',
      category: 'unknown',
      isDay: true,
    });
    expect(describeWeatherCode(-1, false)).toEqual({
      label: 'Wetterlage',
      category: 'unknown',
      isDay: false,
    });
    expect(describeWeatherCode(1000)).toEqual({
      label: 'Wetterlage',
      category: 'unknown',
      isDay: true,
    });
  });
});

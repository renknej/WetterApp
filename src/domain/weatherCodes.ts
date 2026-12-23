export type WeatherIconCategory =
  | 'clear'
  | 'partly-cloudy'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'freezing-rain'
  | 'snow'
  | 'showers'
  | 'thunderstorm'
  | 'unknown';

export interface WeatherCodeDescription {
  label: string;
  category: WeatherIconCategory;
  isDay: boolean;
}

const WEATHER_CODES: Record<number, { label: string; category: WeatherIconCategory }> = {
  0: { label: 'Klar', category: 'clear' },
  1: { label: 'Überwiegend klar', category: 'clear' },
  2: { label: 'Teils wolkig', category: 'partly-cloudy' },
  3: { label: 'Bedeckt', category: 'cloudy' },
  45: { label: 'Nebel', category: 'fog' },
  48: { label: 'Nebel', category: 'fog' },
  51: { label: 'Nieselregen', category: 'drizzle' },
  53: { label: 'Nieselregen', category: 'drizzle' },
  55: { label: 'Nieselregen', category: 'drizzle' },
  56: { label: 'Gefrierender Nieselregen', category: 'freezing-rain' },
  57: { label: 'Gefrierender Nieselregen', category: 'freezing-rain' },
  61: { label: 'Regen', category: 'rain' },
  63: { label: 'Regen', category: 'rain' },
  65: { label: 'Regen', category: 'rain' },
  66: { label: 'Gefrierender Regen', category: 'freezing-rain' },
  67: { label: 'Gefrierender Regen', category: 'freezing-rain' },
  71: { label: 'Schneefall', category: 'snow' },
  73: { label: 'Schneefall', category: 'snow' },
  75: { label: 'Schneefall', category: 'snow' },
  77: { label: 'Schneegriesel', category: 'snow' },
  80: { label: 'Regenschauer', category: 'showers' },
  81: { label: 'Regenschauer', category: 'showers' },
  82: { label: 'Regenschauer', category: 'showers' },
  85: { label: 'Schneeschauer', category: 'showers' },
  86: { label: 'Schneeschauer', category: 'showers' },
  95: { label: 'Gewitter', category: 'thunderstorm' },
  96: { label: 'Gewitter mit Hagel', category: 'thunderstorm' },
  99: { label: 'Gewitter mit Hagel', category: 'thunderstorm' },
};

export function describeWeatherCode(code: number, isDay = true): WeatherCodeDescription {
  const entry = WEATHER_CODES[code];
  if (!entry) {
    return { label: 'Wetterlage', category: 'unknown', isDay };
  }
  return { label: entry.label, category: entry.category, isDay };
}

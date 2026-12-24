import { describe, expect, it } from 'vitest';
import {
  FALLBACK_FORECAST_MODEL,
  NATIONAL_FORECAST_MODELS,
  resolveForecastModel,
} from './forecastModels';

describe('resolveForecastModel', () => {
  it.each([
    ['DE', 'icon_seamless', 'Deutscher Wetterdienst (DWD)'],
    ['AT', 'geosphere_seamless', 'GeoSphere Austria'],
    ['CH', 'meteoswiss_icon_seamless', 'MeteoSchweiz'],
    ['LI', 'meteoswiss_icon_seamless', 'MeteoSchweiz'],
    ['FR', 'meteofrance_seamless', 'Météo-France'],
    ['MC', 'meteofrance_seamless', 'Météo-France'],
    ['GB', 'ukmo_seamless', 'UK Met Office (UKMO)'],
    ['IE', 'ukmo_seamless', 'UK Met Office (UKMO)'],
    ['US', 'gfs_seamless', 'NOAA / National Weather Service (USA)'],
    ['CA', 'gem_seamless', 'Environment and Climate Change Canada'],
    ['JP', 'jma_seamless', 'Japan Meteorological Agency (JMA)'],
    ['NL', 'knmi_seamless', 'Koninklijk Nederlands Meteorologisch Instituut (KNMI)'],
    ['BE', 'knmi_seamless', 'Koninklijk Nederlands Meteorologisch Instituut (KNMI)'],
    ['LU', 'knmi_seamless', 'Koninklijk Nederlands Meteorologisch Instituut (KNMI)'],
    ['DK', 'dmi_seamless', 'Danmarks Meteorologiske Institut (DMI)'],
    ['NO', 'metno_seamless', 'MET Norway (met.no)'],
    ['SE', 'metno_seamless', 'MET Norway (met.no)'],
    ['FI', 'metno_seamless', 'MET Norway (met.no)'],
    ['IS', 'metno_seamless', 'MET Norway (met.no)'],
    ['CZ', 'chmi_aladin_seamless', 'Czech Hydrometeorological Institute (CHMI)'],
    ['SK', 'chmi_aladin_seamless', 'Czech Hydrometeorological Institute (CHMI)'],
    ['IT', 'italia_meteo_arpae_icon_2i', 'ItaliaMeteo / ARPAE'],
    ['SM', 'italia_meteo_arpae_icon_2i', 'ItaliaMeteo / ARPAE'],
    ['VA', 'italia_meteo_arpae_icon_2i', 'ItaliaMeteo / ARPAE'],
    ['CN', 'cma_grapes_global', 'China Meteorological Administration (CMA)'],
  ])('wählt für %s das nationale Modell %s', (countryCode, id, provider) => {
    const selection = resolveForecastModel(countryCode);
    expect(selection).toMatchObject({ id, provider, local: true });
    expect(selection.label.length).toBeGreaterThan(0);
  });

  it('normalisiert Ländercodes (Kleinschreibung/Leerzeichen)', () => {
    expect(resolveForecastModel(' de ').id).toBe('icon_seamless');
    expect(resolveForecastModel('fr').id).toBe('meteofrance_seamless');
  });

  it('fällt bei fehlendem, unbekanntem oder nicht unterstütztem Land auf Best Match zurück', () => {
    for (const countryCode of [undefined, null, '', '  ', 'ES', 'BR', 'AU', 'XX']) {
      expect(resolveForecastModel(countryCode)).toEqual(FALLBACK_FORECAST_MODEL);
    }
    expect(FALLBACK_FORECAST_MODEL.id).toBeNull();
    expect(FALLBACK_FORECAST_MODEL.local).toBe(false);
  });

  it('verwendet eindeutige Modell-IDs und deckt jedes Land nur einmal ab', () => {
    const ids = NATIONAL_FORECAST_MODELS.map((model) => model.id);
    expect(new Set(ids).size).toBe(ids.length);

    const countries = NATIONAL_FORECAST_MODELS.flatMap((model) => [...model.countryCodes]);
    expect(new Set(countries).size).toBe(countries.length);
  });
});

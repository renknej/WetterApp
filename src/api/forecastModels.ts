/**
 * Auswahl des lokalen Prognosemodells je Staat.
 *
 * Die App bezieht alle Vorhersagen über Open-Meteo, fordert dort aber
 * gezielt das nationale Wettermodell des Landes an, in dem der Ort liegt
 * (z. B. DWD ICON in Deutschland, Météo-France in Frankreich, UK Met Office
 * im Vereinigten Königreich, NOAA GFS in den USA). Für Länder ohne
 * angebundenes nationales Modell bleibt `models` leer; Open-Meteo wählt
 * dann per Best Match automatisch ein passendes regionales/globales Modell.
 */

export interface ForecastModelSelection {
  /** Open-Meteo-Modell-ID; `null` = automatische Best-Match-Auswahl. */
  id: string | null;
  /** Kurzer Anzeigename des Modells. */
  label: string;
  /** Nationaler Wetterdienst bzw. Anbieter. */
  provider: string;
  /** `true`, wenn ein nationales Modell gewählt wurde. */
  local: boolean;
}

interface NationalForecastModel {
  id: string;
  label: string;
  provider: string;
  countryCodes: readonly string[];
}

/** Geprüfte nationale Modelle (Open-Meteo `models`-Parameter). */
export const NATIONAL_FORECAST_MODELS: readonly NationalForecastModel[] = [
  {
    id: 'icon_seamless',
    label: 'DWD ICON',
    provider: 'Deutscher Wetterdienst (DWD)',
    countryCodes: ['DE'],
  },
  {
    id: 'geosphere_seamless',
    label: 'GeoSphere Austria',
    provider: 'GeoSphere Austria',
    countryCodes: ['AT'],
  },
  {
    id: 'meteoswiss_icon_seamless',
    label: 'MeteoSwiss ICON',
    provider: 'MeteoSchweiz',
    countryCodes: ['CH', 'LI'],
  },
  {
    id: 'meteofrance_seamless',
    label: 'Météo-France AROME/ARPEGE',
    provider: 'Météo-France',
    countryCodes: ['FR', 'MC'],
  },
  {
    id: 'ukmo_seamless',
    label: 'UK Met Office',
    provider: 'UK Met Office (UKMO)',
    countryCodes: ['GB', 'IE'],
  },
  {
    id: 'gfs_seamless',
    label: 'NOAA GFS',
    provider: 'NOAA / National Weather Service (USA)',
    countryCodes: ['US'],
  },
  {
    id: 'gem_seamless',
    label: 'ECCC GEM',
    provider: 'Environment and Climate Change Canada',
    countryCodes: ['CA'],
  },
  {
    id: 'jma_seamless',
    label: 'JMA MSM/GSM',
    provider: 'Japan Meteorological Agency (JMA)',
    countryCodes: ['JP'],
  },
  {
    id: 'knmi_seamless',
    label: 'KNMI HARMONIE',
    provider: 'Koninklijk Nederlands Meteorologisch Instituut (KNMI)',
    countryCodes: ['NL', 'BE', 'LU'],
  },
  {
    id: 'dmi_seamless',
    label: 'DMI HARMONIE',
    provider: 'Danmarks Meteorologiske Institut (DMI)',
    countryCodes: ['DK'],
  },
  {
    id: 'metno_seamless',
    label: 'MET Nordic',
    provider: 'MET Norway (met.no)',
    countryCodes: ['NO', 'SE', 'FI', 'IS'],
  },
  {
    id: 'chmi_aladin_seamless',
    label: 'CHMI Aladin',
    provider: 'Czech Hydrometeorological Institute (CHMI)',
    countryCodes: ['CZ', 'SK'],
  },
  {
    id: 'italia_meteo_arpae_icon_2i',
    label: 'ItaliaMeteo ICON 2I',
    provider: 'ItaliaMeteo / ARPAE',
    countryCodes: ['IT', 'SM', 'VA'],
  },
  {
    id: 'cma_grapes_global',
    label: 'CMA GRAPES',
    provider: 'China Meteorological Administration (CMA)',
    countryCodes: ['CN'],
  },
];

const BY_COUNTRY = new Map<string, NationalForecastModel>();
for (const model of NATIONAL_FORECAST_MODELS) {
  for (const countryCode of model.countryCodes) {
    BY_COUNTRY.set(countryCode, model);
  }
}

/** Fallback ohne `models`-Parameter: Open-Meteo wählt lokal/regional passend aus. */
export const FALLBACK_FORECAST_MODEL: ForecastModelSelection = Object.freeze({
  id: null,
  label: 'Open-Meteo Best Match',
  provider: 'automatische lokale Modellwahl',
  local: false,
});

/**
 * Wählt das nationale Modell anhand des ISO-3166-1-Alpha-2-Ländercodes
 * (z. B. `DE`, `FR`, `US`). Unbekannte, fehlende oder nicht unterstützte
 * Länder fallen auf Open-Meteo Best Match zurück.
 */
export function resolveForecastModel(countryCode?: string | null): ForecastModelSelection {
  const normalized = countryCode?.trim().toUpperCase();
  const model = normalized ? BY_COUNTRY.get(normalized) : undefined;
  if (!model) return FALLBACK_FORECAST_MODEL;
  return {
    id: model.id,
    label: model.label,
    provider: model.provider,
    local: true,
  };
}

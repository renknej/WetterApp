/**
 * Karten-Layer-Katalog (fachliche Grundlage, ohne UI und Netzabruf).
 *
 * Die Konfiguration entspricht PLAN §6.7: DWD-WMS-Layer/Styles, Zeitschritt,
 * maximale Frame-Anzahl, Zoomgrenze sowie eine monochrome Legende je Layer.
 */

export type MapLayerId =
  'lage' | 'temperatur' | 'wind' | 'regen' | 'radar' | 'satellit' | 'warnungen';

export interface MapLayerLegendEntry {
  label: string;
  hint?: string;
  pattern: 'solid' | 'dashed' | 'dots' | 'stripes';
}

export interface MapLayer {
  id: MapLayerId;
  title: string;
  description: string;
  region: 'europa' | 'deutschland';
  wmsLayers: Array<{ layer: string; style: string }>;
  /** Zeitschritt in Minuten; 0 = nur aktueller Stand, keine Zeitleiste. */
  stepMinutes: number;
  maxFrames: number;
  maxZoom: number;
  legend: MapLayerLegendEntry[];
  monoNote?: string;
}

export const LAYER_ORDER: MapLayerId[] = [
  'lage',
  'temperatur',
  'wind',
  'regen',
  'radar',
  'satellit',
  'warnungen',
];

export const LAYERS: Record<MapLayerId, MapLayer> = {
  lage: {
    id: 'lage',
    title: 'Wetterlage',
    description:
      'Großräumige Wetterlage in Europa: Isobaren des Bodendrucks und Niederschlag der letzten 3 Stunden.',
    region: 'europa',
    wmsLayers: [
      {
        layer: 'dwd:Icon-eu_reg00625_fd_sl_QFF',
        style: 'icon-eu_reg00625_fd_sl_qff_isolines',
      },
      {
        layer: 'dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H',
        style: 'icon-eu_reg00625_fd_sl_totprec03h_lawa',
      },
    ],
    stepMinutes: 180,
    maxFrames: 24,
    maxZoom: 7,
    legend: [
      { label: 'Isobaren (Bodendruck, hPa)', hint: 'Linien gleichen Luftdrucks', pattern: 'solid' },
      {
        label: 'Niederschlag 3 h (mm)',
        hint: 'Niederschlagsmenge der letzten 3 Stunden',
        pattern: 'stripes',
      },
      { label: 'Druckzentrum', hint: 'Hoch- und Tiefdruckgebiete', pattern: 'dashed' },
    ],
    monoNote:
      'Isobaren bleiben als Linien erhalten; Niederschlagsflächen in Graustufen mit Musterlegende.',
  },
  temperatur: {
    id: 'temperatur',
    title: 'Temperatur 2 m',
    description: 'Lufttemperatur in 2 m Höhe über dem Boden, europaweite Analyse und Prognose.',
    region: 'europa',
    wmsLayers: [
      {
        layer: 'dwd:Icon_reg025_fd_sl_T2M',
        style: 'icon_reg025_fd_sl_t2m_wmc_isoarea',
      },
    ],
    stepMinutes: 360,
    maxFrames: 24,
    maxZoom: 7,
    legend: [
      { label: 'Temperatur unter 0 °C', hint: 'Frost', pattern: 'dashed' },
      { label: 'Temperatur 0 °C bis 15 °C', pattern: 'dots' },
      { label: 'Temperatur über 25 °C', hint: 'Sehr warm', pattern: 'stripes' },
      { label: 'Isothermen', hint: 'Linien gleicher Temperatur', pattern: 'solid' },
    ],
  },
  wind: {
    id: 'wind',
    title: 'Wind 10 m',
    description: 'Windrichtung und Windstärke in 10 m Höhe, dargestellt als Windpfeile.',
    region: 'europa',
    wmsLayers: [
      {
        layer: 'dwd:Icon_reg025_fd_sl_UV10M',
        style: 'icon_reg025_fd_sl_uv10m_wmc_windbarbs',
      },
    ],
    stepMinutes: 360,
    maxFrames: 24,
    maxZoom: 7,
    legend: [
      { label: 'Windpfeile', hint: 'Richtung und Stärke des Winds', pattern: 'solid' },
      { label: 'Schwacher Wind', hint: 'Kürzere Pfeile', pattern: 'dashed' },
      { label: 'Starker Wind', hint: 'Längere Pfeile mit Fahnen', pattern: 'stripes' },
    ],
  },
  regen: {
    id: 'regen',
    title: 'Niederschlag',
    description: 'Prognostizierter Niederschlag der letzten 3 Stunden für Europa.',
    region: 'europa',
    wmsLayers: [
      {
        layer: 'dwd:Icon-eu_reg00625_fd_sl_TOTPREC03H',
        style: 'icon-eu_reg00625_fd_sl_totprec03h_lawa',
      },
    ],
    stepMinutes: 180,
    maxFrames: 24,
    maxZoom: 7,
    legend: [
      { label: 'Leichter Niederschlag', pattern: 'dots' },
      {
        label: 'Niederschlag 3 h (mm)',
        hint: 'Niederschlagsmenge der letzten 3 Stunden',
        pattern: 'stripes',
      },
      { label: 'Starker Niederschlag', pattern: 'solid' },
    ],
  },
  radar: {
    id: 'radar',
    title: 'Radar (Deutschland)',
    description:
      'Gemessene Niederschlagsintensität aus dem deutschen Wetterradar, nur Deutschland.',
    region: 'deutschland',
    wmsLayers: [
      {
        layer: 'dwd:Niederschlagsradar',
        style: 'niederschlagsradar',
      },
    ],
    stepMinutes: 5,
    maxFrames: 24,
    maxZoom: 8,
    legend: [
      { label: 'Leichte Niederschlagsintensität', pattern: 'dots' },
      { label: 'Niederschlagsintensität (mm/h)', pattern: 'stripes' },
      { label: 'Starke Niederschlagsintensität', pattern: 'solid' },
    ],
  },
  satellit: {
    id: 'satellit',
    title: 'Satellit',
    description: 'Satellitenbild (Meteosat): RGB am Tag und Infrarot nachts, europaweit.',
    region: 'europa',
    wmsLayers: [
      {
        layer: 'dwd:Satellite_meteosat_1km_euat_rgb_day_hrv_and_night_ir108_3h',
        style: 'raster',
      },
    ],
    stepMinutes: 180,
    maxFrames: 24,
    maxZoom: 7,
    legend: [
      { label: 'Wolkenbedeckung', hint: 'Helle Bereiche zeigen Wolken', pattern: 'solid' },
      { label: 'Landoberfläche', pattern: 'dashed' },
      { label: 'Meer', pattern: 'dots' },
    ],
    monoNote: 'RGB-Tag/Nacht-IR nur in Graustufen; nur so weit monochrom lesbar.',
  },
  warnungen: {
    id: 'warnungen',
    title: 'Warnungen (Deutschland)',
    description: 'Aktuelle amtliche Wetterwarnungen für Deutschland, nur aktueller Stand.',
    region: 'deutschland',
    wmsLayers: [
      {
        layer: 'dwd:Warnungen_Gemeinden_vereinigt',
        style: 'Warnungen_Landkreise',
      },
    ],
    stepMinutes: 0,
    maxFrames: 1,
    maxZoom: 8,
    legend: [
      { label: 'Wetterwarnung', hint: 'Erhöhte Vorsicht empfohlen', pattern: 'dashed' },
      { label: 'Schwere Wetterwarnung', pattern: 'stripes' },
      { label: 'Unwetterwarnung', pattern: 'solid' },
    ],
  },
};

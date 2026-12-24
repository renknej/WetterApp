import { useEnsemble } from '../../api/queries';
import { BottomSheet } from '../../components/BottomSheet';
import type { ForecastData, Place } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { buildUncertaintyBands } from './bands';
import { DailyList } from './DailyList';

export interface DailySheetProps {
  open: boolean;
  onClose: () => void;
  place: Pick<Place, 'id' | 'latitude' | 'longitude' | 'countryCode'>;
  forecast: ForecastData;
  settings: AppSettings;
}

/** „Alle 10 Tage“: vollständige Tagesliste inkl. Unsicherheitsbändern. */
export function DailySheet({ open, onClose, place, forecast, settings }: DailySheetProps) {
  // Ensemble wird erst geladen, wenn das Sheet geöffnet wird.
  const ensemble = useEnsemble(place, { enabled: open });
  const bands = buildUncertaintyBands(ensemble.data, forecast, settings);

  return (
    <BottomSheet open={open} onClose={onClose} title="10-Tage-Vorhersage">
      <DailyList
        days={forecast.daily}
        hours={forecast.hourly}
        timezone={forecast.timezone}
        settings={settings}
        bands={bands}
      />
    </BottomSheet>
  );
}

import { BottomSheet } from '../../components/BottomSheet';
import type { ForecastData, Place } from '../../domain/types';
import type { AppSettings } from '../settings/settingsStore';
import { UncertaintyPanel } from '../uncertainty/UncertaintyPanel';

export interface UncertaintySheetProps {
  open: boolean;
  onClose: () => void;
  place: Pick<Place, 'id' | 'latitude' | 'longitude' | 'countryCode'>;
  forecast: ForecastData;
  settings: AppSettings;
}

/** Unsicherheit: Ensemble wird erst beim Öffnen dieses Sheets geladen. */
export function UncertaintySheet({ open, onClose, place, forecast, settings }: UncertaintySheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title="Unsicherheit">
      <UncertaintyPanel
        place={place}
        forecast={forecast}
        enabled={open}
        settings={settings}
        showExplanation={false}
      />
    </BottomSheet>
  );
}

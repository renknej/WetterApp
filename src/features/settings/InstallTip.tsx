import { useState } from 'react';
import {
  dismissInstallHint,
  getVisitCount,
  hasDismissedInstallHint,
  isStandalone,
  useInstall,
} from '../../pwa/install';

export function InstallTip() {
  const { installed } = useInstall();
  const [dismissed, setDismissed] = useState(hasDismissedInstallHint);
  const [visitCount] = useState(getVisitCount);

  if (visitCount < 2 || isStandalone() || installed || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    dismissInstallHint();
    setDismissed(true);
  };

  return (
    <aside role="status" aria-live="polite">
      <p>Tipp: Wetter lässt sich zum Home-Bildschirm hinzufügen – mehr in den Einstellungen.</p>
      <button type="button" onClick={handleDismiss}>
        Ausblenden
      </button>
    </aside>
  );
}

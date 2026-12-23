import { useState } from 'react';
import { isIOS, isStandalone, promptInstall, useInstall } from '../../pwa/install';

export function InstallHint() {
  const { canInstall, installed } = useInstall();
  const [status, setStatus] = useState('');

  if (isStandalone() || installed) {
    return null;
  }

  const handleInstall = async () => {
    const result = await promptInstall();
    if (result === 'accepted') {
      setStatus('Installationsdialog geöffnet.');
    } else if (result === 'dismissed') {
      setStatus('Installation abgebrochen.');
    } else {
      setStatus('Installation nicht verfügbar.');
    }
  };

  return (
    <section aria-labelledby="app-installieren">
      <h2 id="app-installieren">App installieren</h2>
      {canInstall ? (
        <button type="button" onClick={() => void handleInstall()}>
          App installieren
        </button>
      ) : isIOS() ? (
        <p>In Safari: Teilen-Symbol antippen → Zum Home-Bildschirm → Hinzufügen.</p>
      ) : (
        <p>
          Über das Browsermenü installieren (z. B. App installieren oder Zum Startbildschirm
          hinzufügen).
        </p>
      )}
      {status && (
        <p role="status" aria-live="polite">
          {status}
        </p>
      )}
    </section>
  );
}

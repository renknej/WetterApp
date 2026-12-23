import { useState, useSyncExternalStore } from 'react';
import { applyUpdate, dismissOfflineReady, getPwaState, subscribePwaState } from './registerSW';

const OFFLINE_READY_SHOWN_KEY = 'wetter.offlineReadyShown.v1';

function hasShownOfflineReady(): boolean {
  try {
    return localStorage.getItem(OFFLINE_READY_SHOWN_KEY) === '1';
  } catch {
    return false;
  }
}

export function ReloadPrompt() {
  const { needRefresh, offlineReady } = useSyncExternalStore(
    subscribePwaState,
    getPwaState,
    getPwaState,
  );
  const [offlineReadyShown, setOfflineReadyShown] = useState(hasShownOfflineReady);

  const handleCloseOfflineReady = () => {
    try {
      localStorage.setItem(OFFLINE_READY_SHOWN_KEY, '1');
    } catch {
      // Storage nicht verfügbar: Hinweis wird über den lokalen Zustand ausgeblendet.
    }
    setOfflineReadyShown(true);
    dismissOfflineReady();
  };

  return (
    <>
      {needRefresh && (
        <aside role="alert" aria-live="assertive">
          <p>Neue Version verfügbar</p>
          <button type="button" onClick={() => applyUpdate(true)}>
            Neu laden
          </button>
          <button type="button" onClick={() => applyUpdate(false)}>
            Später
          </button>
        </aside>
      )}
      {offlineReady && !offlineReadyShown && (
        <aside role="status" aria-live="polite">
          <p>App ist jetzt offline verfügbar.</p>
          <button type="button" onClick={handleCloseOfflineReady}>
            Schließen
          </button>
        </aside>
      )}
    </>
  );
}

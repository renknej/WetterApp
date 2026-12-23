import './styles/reset.css';
import './styles/tokens.css';
import './styles/global.css';
import './styles/components.css';
import './styles/layout.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { initInstallPrompt } from './pwa/install';
import { initPWA } from './pwa/registerSW';
import { setupOnlineManager } from './pwa/useOnline';

setupOnlineManager();
initInstallPrompt();

initPWA();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root-Element mit id="root" wurde nicht gefunden.');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { Link, Outlet } from 'react-router-dom';
import { NavTabs } from '../components/NavTabs';
import { InstallTip } from '../features/settings/InstallTip';

function GearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
    </svg>
  );
}

export function AppLayout() {
  return (
    <div className="app-layout">
      <a className="skip-link" href="#hauptinhalt">
        Zum Inhalt springen
      </a>
      <header className="top-bar">
        <span className="top-bar__title">Wetter</span>
        <Link to="/einstellungen" className="top-bar__action" aria-label="Einstellungen">
          <GearIcon />
        </Link>
      </header>
      <InstallTip />
      <main id="hauptinhalt" tabIndex={-1} className="app-layout__main">
        <Outlet />
      </main>
      <NavTabs />
    </div>
  );
}

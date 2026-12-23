import { Outlet } from 'react-router-dom';
import { NavTabs } from '../components/NavTabs';
import { InstallTip } from '../features/settings/InstallTip';

export function AppLayout() {
  return (
    <div className="app-layout">
      <a className="skip-link" href="#hauptinhalt">
        Zum Inhalt springen
      </a>
      <NavTabs />
      <InstallTip />
      <main id="hauptinhalt" tabIndex={-1} className="app-layout__main">
        <Outlet />
      </main>
    </div>
  );
}

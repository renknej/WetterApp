import { NavLink } from 'react-router-dom';

interface NavTarget {
  label: string;
  to: string;
  end?: boolean;
  icon: React.ReactNode;
}

function SunIcon() {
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
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
    </svg>
  );
}

function MapIcon() {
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
      <path d="M9 4 3 6v14l6-2 6 2 6-2V6l-6 2-6-2Z" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  );
}

function PinIcon() {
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
      <path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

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

const NAV_TARGETS: NavTarget[] = [
  { label: 'Wetter', to: '/', end: true, icon: <SunIcon /> },
  { label: 'Karte', to: '/karte', icon: <MapIcon /> },
  { label: 'Orte', to: '/orte', icon: <PinIcon /> },
  { label: 'Einstellungen', to: '/einstellungen', icon: <GearIcon /> },
];

export function NavTabs() {
  return (
    <nav className="nav-tabs" aria-label="Hauptnavigation">
      <ul className="nav-tabs__list">
        {NAV_TARGETS.map((target) => (
          <li className="nav-tabs__item" key={target.to}>
            <NavLink
              to={target.to}
              end={target.end}
              className={({ isActive }) =>
                isActive ? 'nav-tabs__link nav-tabs__link--active' : 'nav-tabs__link'
              }
            >
              {target.icon}
              <span>{target.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

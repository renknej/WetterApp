import { lazy, Suspense } from 'react';
import { createHashRouter, Navigate, type RouteObject } from 'react-router-dom';
import { InfoPage } from '../features/uncertainty/InfoPage';

const MapPage = lazy(() => import('../features/map/MapPage'));
import { PlacesPage } from '../features/places/PlacesPage';
import SettingsPage from '../features/settings/SettingsPage';
import SourcesPage from '../features/settings/SourcesPage';
import { WeatherPage } from '../features/weather/WeatherPage';
import { AppLayout } from './AppLayout';
import { HomeRedirect } from './HomeRedirect';

export const routes: RouteObject[] = [
  {
    element: <AppLayout />,
    children: [
      { path: '/', element: <HomeRedirect /> },
      { path: '/ort/:placeId', element: <WeatherPage /> },
      {
        path: '/karte',
        element: (
          <Suspense fallback={<p>Karte wird geladen …</p>}>
            <MapPage />
          </Suspense>
        ),
      },
      {
        path: '/karte/:layer',
        element: (
          <Suspense fallback={<p>Karte wird geladen …</p>}>
            <MapPage />
          </Suspense>
        ),
      },
      { path: '/orte', element: <PlacesPage /> },
      { path: '/einstellungen', element: <SettingsPage /> },
      { path: '/info/unsicherheit', element: <InfoPage /> },
      { path: '/info/quellen', element: <SourcesPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

export function createAppRouter(): ReturnType<typeof createHashRouter> {
  return createHashRouter(routes);
}

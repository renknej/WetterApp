import { Navigate } from 'react-router-dom';
import { SetupScreen } from '../features/places/SetupScreen';
import { usePlaces } from '../features/places/usePlaces';

export function HomeRedirect() {
  const { activeId } = usePlaces();
  if (activeId) {
    return <Navigate to={`/ort/${encodeURIComponent(activeId)}`} replace />;
  }
  return <SetupScreen />;
}

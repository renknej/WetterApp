import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { RouterProvider } from 'react-router-dom';
import { createQueryClient } from '../api/queries';
import { useTheme } from '../features/settings/useTheme';
import { ErrorBoundary } from './ErrorBoundary';
import { recordVisitOnce } from '../pwa/install';
import { ReloadPrompt } from '../pwa/ReloadPrompt';
import { createAppRouter } from './router';

export function App() {
  // Modul-Flag in recordVisitOnce sorgt dafür, dass nur einmal gezählt wird.
  recordVisitOnce();
  useTheme();
  const [queryClient] = useState(() => createQueryClient());
  const [router] = useState(() => createAppRouter());

  return (
    <QueryClientProvider client={queryClient}>
      <ReloadPrompt />
      <ErrorBoundary>
        <RouterProvider router={router} />
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

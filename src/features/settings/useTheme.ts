import { useEffect } from 'react';
import type { ThemeSetting } from '../../domain/types';
import { useSettings } from './useSettings';

/** Wendet die Theme-Präferenz auf `document.documentElement` an. */
export function applyThemePreference(theme: ThemeSetting): void {
  if (theme === 'dark' || theme === 'light') {
    document.documentElement.dataset.theme = theme;
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

/** Liest die Theme-Präferenz aus den Einstellungen und wendet sie an. */
export function useTheme(): void {
  const { settings } = useSettings();

  useEffect(() => {
    applyThemePreference(settings.theme);
  }, [settings.theme]);
}

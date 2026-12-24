import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

function normalizeBase(raw: string | undefined): string {
  const value = raw?.trim() ? raw.trim() : '/';
  const withLeading = value.startsWith('/') ? value : `/${value}`;
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`;
}

export default defineConfig({
  base: normalizeBase(process.env.BASE_PATH),
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
      manifest: {
        name: 'Wetter',
        short_name: 'Wetter',
        description: 'Wetter-App für aktuelle Wetterinformationen, Karten und Offline-Nutzung.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F3EDE2',
        theme_color: '#F3EDE2',
        categories: ['weather'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: false,
    globals: false,
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['e2e', 'node_modules', 'dist'],
  },
});

process.env.BROWSERSLIST = process.env.BROWSERSLIST || 'defaults';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react({ babel: { configFile: false, babelrc: false } }),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.png',
        'apple-touch-icon.png',
        'pwa-192x192.png',
        'pwa-512x512.png',
      ],
      manifest: {
        name: 'REPZY — Suivi Sportif Offline',
        short_name: 'REPZY',
        description:
          'Application PWA open-source et 100 % hors ligne pour le suivi sportif pas à pas en salle de sport.',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        lang: 'fr',
        start_url: '/',
        scope: '/',
        capture_links: 'existing-client-navigate',
        handle_links: 'preferred',
        launch_handler: {
          client_mode: ['navigate-existing', 'auto'],
        },
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      } as Record<string, unknown>,
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('html2canvas')) {
              return 'vendor-html2canvas';
            }
            if (
              id.includes('jspdf') ||
              id.includes('canvg') ||
              id.includes('stackblur') ||
              id.includes('core-js') ||
              id.includes('svg-pathdata')
            ) {
              return 'vendor-pdf';
            }
            if (id.includes('dexie')) {
              return 'vendor-storage';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
          }
          if (id.includes('/src/data/')) {
            return 'app-data';
          }
          return undefined;
        },
      },
    },
  },
});


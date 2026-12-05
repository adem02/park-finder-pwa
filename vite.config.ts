import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const fromSrc = (path: string): string => fileURLToPath(new URL(`./src/${path}`, import.meta.url));

const DAY_IN_SECONDS = 24 * 60 * 60;

// Ports propres à ParkFinder : une PWA a un service worker et des caches par origine.
// Sur le 5173 par défaut, ils seraient partagés avec les autres projets Vite (ex. havre).
const DEV_PORT = 5190;
const PREVIEW_PORT = 4190;

/**
 * Ouvre d'avance la connexion (DNS + TLS) vers l'API, seulement pour un build branché sur l'API :
 * sur réseau lent, la première requête gagne un aller-retour (audit Slow 4G, lot 1). Sans
 * `crossorigin` : les appels portent les cookies (credentials: 'include'), même file de connexions.
 */
function preconnectApi(): Plugin {
  let origin: string | null = null;
  return {
    name: 'preconnect-api',
    configResolved(config) {
      const { VITE_DATA_SOURCE, VITE_API_URL } = config.env as Record<string, string | undefined>;
      origin = VITE_DATA_SOURCE === 'api' && VITE_API_URL ? new URL(VITE_API_URL).origin : null;
    },
    transformIndexHtml() {
      return origin
        ? [{ tag: 'link', attrs: { rel: 'preconnect', href: origin }, injectTo: 'head' }]
        : [];
    },
  };
}

/** Version affichée dans les Réglages (« Version 0.1.0 »). */
const APP_VERSION = (
  JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION) },
  server: { port: DEV_PORT, strictPort: true },
  preview: { port: PREVIEW_PORT, strictPort: true },
  build: {
    rolldownOptions: {
      output: {
        // Bibliothèques lourdes dans leurs propres fichiers : mieux mises en cache entre deux versions.
        codeSplitting: {
          groups: [
            { name: 'maplibre-vendor', test: /node_modules[\\/]maplibre-gl[\\/]/, priority: 30 },
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            { name: 'tanstack-vendor', test: /node_modules[\\/]@tanstack[\\/]/, priority: 20 },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    preconnectApi(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      // Mode PWA aussi en dev : manifest, service worker et installation sur http://localhost:5173.
      // Le précache complet (hors ligne de toute l'app) ne se teste qu'avec `npm run preview:pwa`.
      devOptions: {
        enabled: true,
        type: 'classic',
        // En dev, dev-dist/ ne contient que le service worker : le motif de précache ne trouve
        // rien et Workbox l'avertit à chaque démarrage. Faux positif, le précache réel est au build.
        suppressWarnings: true,
      },
      manifest: {
        id: '/',
        scope: '/',
        name: 'PlaceGratos',
        short_name: 'PlaceGratos',
        description: 'Trouvez un parking gratuit près de vous.',
        lang: 'fr',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#1756c8',
        background_color: '#101c36',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        // Pas dans le pré-cache (audit Slow 4G, lot 2) : MapLibre (~1,6 Mo avec son worker), que la
        // carte télécharge déjà elle-même, et la démo, inutile à un build branché sur l'API. Le
        // pré-cache les aurait téléchargés une seconde fois au premier passage, en concurrence
        // avec la carte et l'API. Ils sont mis en cache à leur premier usage (règle ci-dessous).
        globIgnores: ['**/maplibre-*', '**/demo-gateways-*', 'splash/**'],
        // Hors ligne en lecture seule (docs/decisions.md) : le service worker garde le shell,
        // les tuiles et les photos. Les données API passent par le cache TanStack Query.
        runtimeCaching: [
          {
            // Fichiers du build (noms avec empreinte, donc immuables) hors pré-cache.
            urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'app-assets',
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * DAY_IN_SECONDS },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Le style désigne la version des tuiles : relu en arrière-plan pour suivre les mises à jour.
            urlPattern: ({ url }) =>
              url.hostname === 'tiles.openfreemap.org' && url.pathname.startsWith('/styles/'),
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'map-style',
              expiration: { maxEntries: 10, maxAgeSeconds: 30 * DAY_IN_SECONDS },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Tuiles, polices et icônes : versionnées dans leur adresse, servies du cache sans
            // être retéléchargées à chaque affichage (audit Slow 4G, lot 1).
            urlPattern: ({ url }) => url.hostname === 'tiles.openfreemap.org',
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-tiles',
              expiration: { maxEntries: 3000, maxAgeSeconds: 30 * DAY_IN_SECONDS },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: ({ url }) => url.hostname === 'res.cloudinary.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'parking-photos',
              expiration: { maxEntries: 200, maxAgeSeconds: 7 * DAY_IN_SECONDS },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      '@domain': fromSrc('domain'),
      '@application': fromSrc('application'),
      '@infrastructure': fromSrc('infrastructure'),
      '@ui': fromSrc('ui'),
      '@main': fromSrc('main'),
    },
  },
  test: {
    include: ['test/**/*.test.{ts,tsx}'],
    environment: 'node',
    setupFiles: ['test/setup.ts'],
  },
});

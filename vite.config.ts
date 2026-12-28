import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

const readPackageVersion = (): string => {
  try {
    const pkgPath = path.resolve(__dirname, 'package.json');
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    if (typeof parsed?.version === 'string' && parsed.version.trim()) {
      return parsed.version.trim();
    }
  } catch {
    // fallback below
  }
  return '1.4.3';
};

const resolveBuildId = (): string => {
  const sha = (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VITE_APP_BUILD_ID ||
    process.env.COMMIT_REF ||
    ''
  )
    .trim()
    .slice(0, 8);
  const deploySuffix = (process.env.VERCEL_DEPLOYMENT_ID || '')
    .trim()
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(-6);
  const stamp = new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  if (sha.length > 0) {
    return `${sha}-${deploySuffix || stamp.slice(-6)}`;
  }
  return deploySuffix ? `${stamp}-${deploySuffix}` : stamp;
};

const resolveDisplayVersion = (baseVersion: string, command: 'build' | 'serve'): string => {
  if (command !== 'build') {
    return baseVersion;
  }
  // Monotonically increasing build counter (10s resolution since 2026-12-01 UTC)
  // so every Vercel deployment automatically increments the displayed App Version.
  const buildCounter = Math.max(
    1,
    Math.floor((Date.now() - Date.UTC(2026, 11, 1)) / 10000)
  );
  return `${baseVersion}.${buildCounter}`;
};

function rofaniVersionManifestPlugin(version: string, buildId: string): Plugin {
  const releasedAt = new Date().toISOString();
  const payload = JSON.stringify({version, buildId, releasedAt}, null, 2);

  return {
    name: 'rofani-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.end(payload);
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
  };
}

export default defineConfig(({command}) => {
  const baseVersion = readPackageVersion();
  const appVersion = resolveDisplayVersion(baseVersion, command);
  const buildId = resolveBuildId();

  return {
    plugins: [
      react(),
      tailwindcss(),
      rofaniVersionManifestPlugin(appVersion, buildId),
      VitePWA({
        registerType: 'autoUpdate',
        filename: 'sw.js',
        manifestFilename: 'manifest.json',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Rofani POS',
          short_name: 'Rofani POS',
          description:
            'Rofani POS — Point of sale, inventory tracking, M-Pesa STK push, expenses, and credit ledger.',
          theme_color: '#0284c7',
          background_color: '#0f172a',
          display: 'standalone',
          orientation: 'portrait',
          scope: '/',
          start_url: '/',
          launch_handler: {
            client_mode: ['focus-existing', 'auto'],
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
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cacheId: `rofani-pos-${buildId}`,
          globPatterns: ['**/*.{js,css,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/version.json', '**/manifest.json', '**/index.html'],
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: null,
          runtimeCaching: [
            {
              urlPattern: /\/version\.json(?:\?.*)?$/i,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({request, url}) =>
                request.mode === 'navigate' || url.pathname === '/index.html',
              handler: 'NetworkFirst',
              options: {
                cacheName: `rofani-html-pages-${buildId}`,
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 5,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
              },
            },
            {
              urlPattern: ({url}) => url.pathname.startsWith('/assets/'),
              handler: 'CacheFirst',
              options: {
                cacheName: `rofani-assets-${buildId}`,
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|woff2?)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'rofani-static-assets',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

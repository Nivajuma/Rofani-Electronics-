import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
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
  let resolvedOutDir = path.resolve(__dirname, 'dist');

  const stampServiceWorker = (source: string) =>
    source
      .replace(/__ROFANI_APP_VERSION__/g, version)
      .replace(/__ROFANI_BUILD_ID__/g, buildId);

  return {
    name: 'rofani-version-manifest',
    configResolved(config) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir || 'dist');
    },
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        res.end(payload);
      });
      server.middlewares.use('/sw.js', (_req, res, next) => {
        try {
          const swPath = path.resolve(__dirname, 'public/sw.js');
          if (!fs.existsSync(swPath)) {
            next();
            return;
          }
          const raw = fs.readFileSync(swPath, 'utf-8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          res.end(stampServiceWorker(raw));
        } catch {
          next();
        }
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
    closeBundle() {
      try {
        const distSwPath = path.join(resolvedOutDir, 'sw.js');
        if (fs.existsSync(distSwPath)) {
          const raw = fs.readFileSync(distSwPath, 'utf-8');
          fs.writeFileSync(distSwPath, stampServiceWorker(raw), 'utf-8');
        }
      } catch {
        // Ignore if outDir/sw.js is not present
      }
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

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
  return '1.4.2';
};

const resolveBuildId = (): string => {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.VITE_APP_BUILD_ID ||
    process.env.COMMIT_REF ||
    '';
  if (sha.trim().length > 0) {
    return sha.trim().slice(0, 8);
  }
  return new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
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

export default defineConfig(() => {
  const appVersion = readPackageVersion();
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

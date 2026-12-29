import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function createBuildVersion(): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  const commitSha = proc?.env?.CF_PAGES_COMMIT_SHA;
  if (commitSha && commitSha.trim().length >= 7) {
    return commitSha.trim().slice(0, 7);
  }
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
    pad(now.getUTCHours()),
    pad(now.getUTCMinutes()),
    pad(now.getUTCSeconds()),
  ].join('');
}

function hendhysPwaPlugin(buildVersion: string): Plugin {
  return {
    name: 'hendhys-pwa-plugin',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.end(
          JSON.stringify({
            version: 'dev',
            builtAt: new Date().toISOString(),
          }),
        );
      });
      server.middlewares.use('/api/health', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.end(
          JSON.stringify({
            ok: true,
            cloudConnected: false,
            mode: 'local',
            dbBytes: null,
            timestamp: new Date().toISOString(),
          }),
        );
      });
    },
    closeBundle() {
      const distDir = path.resolve('dist');
      if (!fs.existsSync(distDir)) return;

      const versionPayload = JSON.stringify(
        {
          version: buildVersion,
          builtAt: new Date().toISOString(),
        },
        null,
        2,
      );
      fs.writeFileSync(path.join(distDir, 'version.json'), `${versionPayload}\n`, 'utf8');

      const swPath = path.join(distDir, 'sw.js');
      if (fs.existsSync(swPath)) {
        const swContent = fs.readFileSync(swPath, 'utf8');
        const updatedSw = swContent.replaceAll('__SW_BUILD_VERSION__', buildVersion);
        fs.writeFileSync(swPath, updatedSw, 'utf8');
      }
    },
  };
}

export default defineConfig(({ command }) => {
  const buildVersion = command === 'serve' ? 'dev' : createBuildVersion();

  return {
    plugins: [react(), hendhysPwaPlugin(buildVersion)],
    define: {
      __APP_BUILD_VERSION__: JSON.stringify(buildVersion),
    },
    server: {
      port: 5173,
      watch: {
        ignored: [
          '**/stitch_hendhy_s_brownies_pos_login/**',
          '**/desktop-kiosk/**',
          '**/functions/**',
          '**/supabase/**',
          '**/electron/**',
          '**/release/**',
        ],
      },
    },
    build: {
      target: 'es2022',
      cssMinify: true,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              /[/\\]node_modules[/\\](react|react-dom|scheduler|react-router|react-router-dom|@remix-run)[/\\]/.test(
                id,
              )
            ) {
              return 'vendor';
            }
          },
        },
      },
    },
  };
});

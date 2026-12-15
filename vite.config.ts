import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const disableHmr = process.env.DISABLE_HMR === 'true';

  return {
    // GitHub Pages repository path
    base: '/Workshop-3/',

    plugins: [
      react(),
      tailwindcss(),

      // Copies src/assets into dist/src/assets
      // so root-relative asset URLs still resolve.
      // Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }

          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');

          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
            });
          }
        },
      },
    ],

    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },

    server: {
      // HMR configuration for AI Studio
      hmr: !disableHmr,

      // File watching configuration
      watch: disableHmr ? null : {},

      proxy: {
        '/api': 'http://127.0.0.1:8000',
        '/docs': 'http://127.0.0.1:8000',
        '/redoc': 'http://127.0.0.1:8000',
        '/openapi.json': 'http://127.0.0.1:8000',
      },
    },
  };
});

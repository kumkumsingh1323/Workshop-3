
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    // GitHub Pages repository path
    base: '/Workshop-3/',

    plugins: [
      react(),
      tailwindcss(),

      // Copies src/assets into dist/
      // so root-relative asset URLs still resolve.
      // Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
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
      hmr: process.env.DISABLE_HMR !== 'true',

      // File watching configuration
      watch: process.env.DISABLE_HMR === 'true' ? null : {},

      proxy: {
        '/api': 'http://127.0.0.1:8000',
        '/docs': 'http://127.0.0.1:8000',
        '/redoc': 'http://127.0.0.1:8000',
        '/openapi.json': 'http://127.0.0.1:8000',
      },
    },
  };
});

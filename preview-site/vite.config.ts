import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Serveur de test autonome : seul le site de prévisualisation du popup est servi,
// sur un port distinct de l'application Noto (1421).
const root = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 1421,
    strictPort: true,
    allowedHosts: true,
  },
  resolve: {
    alias: {
      '@': resolve(root, '../src'),
    },
  },
});

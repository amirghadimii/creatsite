import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

const backend = { target: process.env.VITE_API_BASE_URL || 'http://localhost:3000', changeOrigin: true };

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': backend,
      '/storage/sites': backend,
    },
  },
});

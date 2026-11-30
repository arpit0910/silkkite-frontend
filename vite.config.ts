import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_PROXY_TARGET || 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/api/v1': {
        target: process.env.VITE_BACKEND_PROXY_TARGET || 'http://127.0.0.1:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: process.env.VITE_BACKEND_PROXY_TARGET || 'http://127.0.0.1:4000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});

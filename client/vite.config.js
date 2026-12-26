import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the client runs on 127.0.0.1:5173 and proxies API + sockets to the server on port 5000.
// In production the server serves the built files from client/dist on one port.
export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:5000', changeOrigin: true },
      '/socket.io': { target: 'http://127.0.0.1:5000', ws: true },
    },
  },
});

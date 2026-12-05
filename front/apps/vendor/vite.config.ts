import { defineConfig, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import http from 'http';

const keepAliveAgent = new http.Agent({ keepAlive: true, maxSockets: 64 });

const configureProxy: NonNullable<ProxyOptions['configure']> = (proxy) => {
  proxy.on('error', (_err, _req, res) => {
    if (res && 'writeHead' in res && !res.headersSent) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'error', msg: 'Xidmət hazırlanır...' }));
    }
  });
  proxy.on('proxyReqWs', (_proxyReq, _req, socket) => {
    socket.on('error', () => {});
  });
};

export default defineConfig({
  base: '/vendor/',
  plugins: [react()],
  resolve: {
    alias: {
      '@toursales/types': resolve(__dirname, '../../packages/types/src/index.ts'),
      '@toursales/ui': resolve(__dirname, '../../packages/ui/src/index.ts'),
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    host: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        agent: keepAliveAgent,
        configure: configureProxy,
      },
      '/uploads': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        agent: keepAliveAgent,
        configure: configureProxy,
      },
      '/public': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        agent: keepAliveAgent,
        configure: configureProxy,
      },
    },
  },
});

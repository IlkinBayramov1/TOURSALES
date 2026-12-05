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

const redirectTrailingSlashPlugin = () => ({
  name: 'redirect-trailing-slash',
  configureServer(server: any) {
    server.middlewares.use((req: any, res: any, next: any) => {
      const url = req.url || '';
      if (url === '/vendor' || url.startsWith('/vendor?')) {
        res.writeHead(302, { Location: '/vendor/' });
        return res.end();
      }
      if (url === '/admin' || url.startsWith('/admin?')) {
        res.writeHead(302, { Location: '/admin/' });
        return res.end();
      }
      next();
    });
  },
});

export default defineConfig({
  plugins: [react(), redirectTrailingSlashPlugin()],
  resolve: {
    alias: {
      '@toursales/types': resolve(__dirname, '../../packages/types/src/index.ts'),
      '@toursales/ui': resolve(__dirname, '../../packages/ui/src/index.ts'),
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    proxy: {
      '/vendor': {
        target: 'http://127.0.0.1:5174',
        changeOrigin: true,
        ws: true,
        agent: keepAliveAgent,
        configure: configureProxy,
      },
      '/admin': {
        target: 'http://127.0.0.1:5175',
        changeOrigin: true,
        ws: true,
        agent: keepAliveAgent,
        configure: configureProxy,
      },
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
      '/socket.io': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        ws: true,
        configure: configureProxy,
      },
    },
  },
});

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const backendTarget = env.VITE_BACKEND_TARGET ?? 'http://localhost:3100';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
          configure: (proxy) => {
            const proxyEvents = proxy as unknown as {
              on: (
                event: 'proxyReq',
                listener: (
                  proxyReq: { setHeader(name: string, value: string): void },
                  req: { socket: { remoteAddress?: string } },
                ) => void,
              ) => void;
            };

            proxyEvents.on('proxyReq', (proxyReq, req) => {
              // Use the TCP peer observed by Vite, not a client-supplied
              // X-Forwarded-For value. The backend trusts loopback proxies only.
              const remoteAddress = req.socket.remoteAddress;
              if (remoteAddress) {
                proxyReq.setHeader(
                  'X-Forwarded-For',
                  remoteAddress.replace(/^::ffff:/i, ''),
                );
              }
            });
          },
        },
      },
    },
  };
});

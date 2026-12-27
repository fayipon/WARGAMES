import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        configure(proxy) {
          // Only rewrite origins of same-origin requests from this local Vite server.
          proxy.on('proxyReq', (upstream, req) => {
            if (req.headers.origin === 'http://' + req.headers.host) {
              upstream.setHeader('Origin', 'http://127.0.0.1:8787')
            }
          })
        },
      },
    },
  },
})

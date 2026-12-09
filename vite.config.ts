import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import wasm from 'vite-plugin-wasm'
import prerender from './scripts/prerender.mjs'

/*
 * Cross-origin isolation lets the AVIF, JPEG XL and PNG encoders use threads (they need
 * SharedArrayBuffer). The same headers are served in production from public/_headers.
 */
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp'
}

/** Vite's server.headers misses some responses (module workers among them); set them on all. */
const crossOriginIsolation = (): Plugin => ({
  name: 'cross-origin-isolation',
  configureServer(server) {
    server.middlewares.use((_req, res, next) => {
      for (const [key, value] of Object.entries(isolation)) res.setHeader(key, value)
      next()
    })
  },
  configurePreviewServer(server) {
    server.middlewares.use((_req, res, next) => {
      for (const [key, value] of Object.entries(isolation)) res.setHeader(key, value)
      next()
    })
  }
})

export default defineConfig({
  server: {
    port: 5174,
    headers: isolation
  },
  preview: {
    headers: isolation
  },
  plugins: [
    crossOriginIsolation(),
    wasm(),
    vue(),
    prerender(),
    VitePWA({
      registerType: 'autoUpdate',
      // After the prerender, so the service worker precaches the rendered pages.
      integration: { closeBundleOrder: 'post' },
      includeAssets: ['favicon.svg', 'favicon-v3.svg', 'favicon.ico'],
      manifest: {
        name: 'Shifteo',
        short_name: 'Shifteo',
        description: 'Compress and convert images and videos in your browser, without uploading them.',
        theme_color: '#1c1d1b',
        background_color: '#1c1d1b',
        display: 'standalone',
        icons: [
          {
            src: '/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB (for large WASM files)
        runtimeCaching: [
          {
            urlPattern: /\.wasm$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'wasm-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 30 // 30 days
              }
            }
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      '@': Bun.fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  build: {
    target: 'es2022'
  },
  worker: {
    format: 'es',
    plugins: () => [wasm()]
  },
  optimizeDeps: {
    exclude: ['@jsquash/png', '@jsquash/jpeg', '@jsquash/webp', '@jsquash/avif', '@jsquash/jxl', '@jsquash/oxipng', '@jsquash/resize']
  }
})

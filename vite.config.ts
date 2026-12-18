import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// BASE is the GitHub Pages path, e.g. /fitness-app/
const base = process.env.BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        name: 'Plates',
        short_name: 'Plates',
        description: 'Food diary and training log',
        theme_color: '#E9ECEE',
        background_color: '#E9ECEE',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /openfoodfacts\.org\/api\/v2\/product/,
            handler: 'NetworkFirst',
            options: { cacheName: 'off-products', expiration: { maxEntries: 500 } },
          },
        ],
      },
    }),
  ],
})

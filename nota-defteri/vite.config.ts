import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' : uygulama hangi alt adreste yayınlanırsa yayınlansın (/, /nota/, önizleme) çalışır.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      injectRegister: null, // kayıt src/main.tsx içinde, hata yakalanarak yapılır
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Nota Defteri',
        short_name: 'Nota Defteri',
        description: 'Telefonda profesyonel nota yazımı',
        lang: 'tr',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#f4f1ea',
        theme_color: '#b3261e',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Nota motoru (≈8 MB) iki kopyadır: Worker'daki ve Worker açılamazsa kullanılan ana iş parçacığı kopyası.
        // Kurulumda ikisi de indirilmesin: hangisi kullanılırsa ilk kullanımda önbelleğe alınır.
        globIgnores: ['**/verovio.worker-*.js', '**/verovio-module-*.js'],
        maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/assets\/verovio(\.worker|-module)-[\w-]+\.js$/,
            handler: 'CacheFirst',
            options: { cacheName: 'nota-motoru', expiration: { maxEntries: 4 } },
          },
          {
            // Çalgı örnekleri: ilk çalmada indirilir, sonra çevrimdışı çalar.
            urlPattern: /\/sesler\/[\w-]+\/[\w-]+\.mp3$/,
            handler: 'CacheFirst',
            options: { cacheName: 'nota-sesler', expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 8000 },
});

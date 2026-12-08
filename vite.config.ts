import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const nativeBuild = process.env.VITE_NATIVE === '1'

export default defineConfig({
  base: nativeBuild ? './' : '/',
  server: {
    watch: {
      // Native packaging writes large, sometimes locked binaries into these
      // folders. Watching them can crash the dev server (EBUSY on electron.exe).
      ignored: ['**/release/**', '**/dist/**', '**/dist-native/**', '**/android/**'],
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Tempo — 个人任务与时间管理',
        short_name: 'Tempo',
        description: '一个安静、快速、本地优先的个人任务与时间管理工具。',
        theme_color: '#0d0e11',
        background_color: '#0d0e11',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        lang: 'zh-CN',
        categories: ['productivity', 'utilities'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})

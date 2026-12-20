/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  base: './',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@mass-laundry/shared-types': path.resolve(__dirname, '../packages/shared-types/src/index.ts'),
    },
  },
  build: {
    target: 'es2020',
    rollupOptions: {
      output: {
        // Keep the big vendor libs in their own cachable chunks so app
        // changes don't invalidate them, and the login screen stays light.
        manualChunks: {
          'vendor-charts': ['recharts'],
          'vendor-motion': ['framer-motion'],
          'vendor-printing': ['esc-pos-encoder'],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    globals: true,
  },
})

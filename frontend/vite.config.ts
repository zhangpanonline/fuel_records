import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'

const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'))

const alias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
  '@fuel': fileURLToPath(new URL('./src/features/fuel', import.meta.url)),
  '@expense': fileURLToPath(new URL('./src/features/expense', import.meta.url)),
  '@okxgrid': fileURLToPath(new URL('./src/features/okxgrid', import.meta.url)),
}

export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(pkg.version),
  },
  build: { sourcemap: false },
  server: {
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
})

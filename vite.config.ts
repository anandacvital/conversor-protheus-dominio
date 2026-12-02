import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// "base" = caminho do site no GitHub Pages (https://<usuario>.github.io/conversor-protheus-dominio/).
export default defineConfig({
  base: process.env.CAMINHO_BASE ?? '/conversor-protheus-dominio/',
  plugins: [react()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
})

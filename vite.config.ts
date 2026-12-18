import { defineConfig } from 'vite'
import { frame } from './src/frame/plugin.ts'

export default defineConfig({
  base: './',
  plugins: [
    frame({
      name: 'Shadows',
      shortName: 'Shadows',
      cachePrefix: 'kukulcan',
      theme: '#103f40',
      background: '#fff4d7',
      bar: '#103f40',
    }),
  ],
})

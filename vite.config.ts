import { defineConfig } from 'vite'
import { frame } from './src/frame/plugin.ts'

export default defineConfig({
  base: './',
  plugins: [
    frame({
      name: 'Shadows',
      shortName: 'Shadows',
      cachePrefix: 'kukulcan',
      theme: '#123e42',
      background: '#eedebc',
      bar: '#123e42',
    }),
  ],
})

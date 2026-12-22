import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

export default defineConfig(({ mode, command }) => {
  const full = command === 'serve' && mode === 'full'
  return {
    base: './',
    build: { license: { fileName: 'THIRD-PARTY-NOTICES.md' } },
    server: {
      host: '127.0.0.1',
      fs: { allow: ['.', '../node_modules'] },
      // Keep the browser-facing Host for the backend's Origin check on writes.
      proxy: full ? {
        '/api/': { target: 'http://127.0.0.1:3000', changeOrigin: false },
      } : undefined,
    },
    plugins: full ? [{
      name:'drum-dev-api',
      transformIndexHtml() {
        return [{ tag:'meta', attrs:{ name:'drum-api', content:'/api/capabilities' }, injectTo:'head' }]
      },
    }] : [{
      name: 'drum-license',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type:'asset', fileName:'LICENSE.txt', source:readFileSync(new URL('../LICENSE',import.meta.url)) })
      },
    }],
  }
})

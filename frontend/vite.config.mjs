import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

export default defineConfig(({ mode, command }) => {
  const full = command === 'serve' && mode === 'full'
  return {
    base: './',
    build: {
      license: { fileName: 'THIRD-PARTY-NOTICES.md' },
      rolldownOptions: {
        onLog(level, log, forward) {
          // Mantine marks React Server Component boundaries. This entry is client-only.
          if (level === 'warn' && log.code === 'MODULE_LEVEL_DIRECTIVE' &&
              log.message.includes('directive "use client"') &&
              /\/node_modules\/@mantine\/(core|hooks)\/esm\//.test(log.id ?? '')) return
          forward(level, log)
        },
        output: {
          codeSplitting: {
            groups: [{ name: 'react', test: /\/node_modules\/(react|react-dom|scheduler)\// }],
          },
        },
      },
    },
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
      generateBundle: {
        order: 'post',
        handler(_, bundle) {
          const license = readFileSync(new URL('../LICENSE',import.meta.url), 'utf8')
          this.emitFile({ type:'asset', fileName:'LICENSE.txt', source:license })
          // 1.4.0 declares MIT in package.json but ships no LICENSE file.
          const notices = bundle['THIRD-PARTY-NOTICES.md']
          const source = 'https://github.com/Andarist/use-composed-ref/blob/ea2c9d969f2f90a349f4c99338b806423824cea2/package.json'
          const terms = license.slice(license.indexOf('Permission is hereby granted')).trim()
          notices.source = notices.source.replace(
            /^(## use-composed-ref - 1\.4\.0 \(MIT\))\n\n(?=## |$)/m,
            `$1\n\n[License declaration](${source})\n\n${terms}\n\n`,
          )
        },
      },
    }],
  }
})

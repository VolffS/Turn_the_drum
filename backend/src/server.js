import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { deployment, storageAccess } from './policy.js'
import { initializeStorage, handleStorage, mediaLimitBytes } from './storage.js'

const policy = deployment(process.env)
const apiOnly = process.argv.includes('--api-only')
const host = apiOnly ? '127.0.0.1' : process.env.HOST ?? '127.0.0.1'
const port = apiOnly ? 3000 : Number(process.env.PORT ?? 3000)
if (!host || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid HOST or PORT')

const dist = new URL('../../frontend/dist/', import.meta.url)
const types = { js:'text/javascript', css:'text/css', woff2:'font/woff2', svg:'image/svg+xml' }
let index
if (!apiOnly) {
  try {
    index = (await readFile(new URL('index.html', dist), 'utf8'))
      .replace('</head>', '<meta name="drum-api" content="/api/capabilities"></head>')
  } catch {
    throw new Error('Сначала выполните pnpm build из корня проекта.')
  }
}

let storageAvailable = false
if (storageAccess(policy) === 'shared') {
  try {
    await initializeStorage()
    storageAvailable = true
  } catch (error) { console.error('Нет доступа к data/shared', error.code) }
}

function sameSite(req) {
  const authority = req.headers.host
  const allowed = new Set([host, req.socket.localAddress, 'localhost'])
  try {
    if (!allowed.has(new URL('http://' + authority).hostname)) return false
    if (req.headers.origin && new URL(req.headers.origin).host !== authority) return false
    return req.headers['x-drum-storage'] === '1' &&
      (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin')
  } catch { return false }
}

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  function send(status, type, body) {
    res.writeHead(status, { 'Content-Type':type, 'X-Content-Type-Options':'nosniff', 'Cache-Control':'no-store' })
    res.end(req.method === 'HEAD' ? undefined : body)
  }
  if (path.startsWith('/api/') && path !== '/api/capabilities') {
    if (storageAccess(policy) !== 'shared' || !sameSite(req)) return send(403,'text/plain','Denied')
    if (!storageAvailable) return send(503,'text/plain','Unavailable')
    return handleStorage(req,path,send)
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'Method not allowed')
  if (path === '/api/capabilities') {
    return send(200, 'application/json', JSON.stringify({
      deployment:policy.mode, access:storageAccess(policy), storageAvailable,
      mediaLimitBytes: storageAvailable ? mediaLimitBytes : undefined,
    }))
  }
  if (index && (path === '/' || path === '/index.html')) return send(200, 'text/html; charset=utf-8', index)
  const asset = /^\/assets\/([a-zA-Z0-9_-]+\.(js|css|woff2|svg))$/.exec(path)
  if (index && asset) {
    try {
      const file = await readFile(new URL('assets/' + asset[1], dist))
      return send(200, types[asset[2]], file)
    } catch { /* Missing build asset. */ }
  }
  send(404, 'text/plain', 'Not found')
})
server.listen(port, host, () => {
  console.log('Turn the Drum (%s, %s) http://%s:%d', policy.mode, apiOnly ? 'API' : 'UI + API', host, port)
})

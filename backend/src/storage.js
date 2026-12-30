import { createHash, randomUUID } from 'node:crypto'
import { link, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { groups, media, requireValid, validate, validateFile, validateGame } from './validation.js'

const root = new URL('../../data/shared/', import.meta.url)
const documentPath = group => new URL(group + '.json', root)
// Both path components are validated, original upload names never form paths.
const filePath = (group, item) => new URL(group + '/' + item.id + '.' + item.name.split('.').pop().toLowerCase(), root)
const maxJson = 5 * 1024 ** 2
const mediaGroups = ['appearance','audio']
const legacyChannels = ['music','mechanics','victory']

// Publish the new manifest before retiring any legacy entries. Hard links keep
// the original bytes available even if migration is interrupted.
async function migrateAudio() {
  const saved = await read('audio')
  const sources = []
  for (const channel of legacyChannels) {
    const {value,revision} = await read(channel)
    if (value) sources.push({channel,value,revision})
  }
  if (!sources.length) return
  if (saved.value && sources.some(s => saved.migrated?.[s.channel] !== s.revision))
    throw new Error('Legacy audio changed since migration')
  if (!saved.value) {
    const files = []
    const selected = {music:-1,mechanics:-1,victory:-1}
    const hashes = new Map()
    const created = []
    const temp = new URL(randomUUID()+'.tmp',root)
    await mkdir(new URL('audio/',root),{recursive:true})
    try {
      for (const {channel,value} of sources) {
        for (const [i,item] of value.files.entries()) {
          const path = filePath(channel,item)
          const hash = createHash('sha256').update(await readFile(path)).digest('hex')
          if (!hashes.has(hash)) {
            const entry = {id:randomUUID(),name:item.name}
            const dest = filePath('audio',entry)
            await link(path,dest)
            created.push(dest)
            hashes.set(hash,files.length)
            files.push(entry)
          }
          if (value.selected === i) selected[channel] = hashes.get(hash)
        }
      }
      const value = {files,selected}
      validate('audio',value)
      const migrated = Object.fromEntries(sources.map(s=>[s.channel,s.revision]))
      await writeFile(temp,JSON.stringify({revision:randomUUID(),value,migrated}),{flag:'wx'})
      await link(temp,documentPath('audio'))
    } catch (error) {
      await Promise.allSettled(created.map(path=>unlink(path)))
      throw error
    } finally { await unlink(temp).catch(()=>{}) }
  }
  for (const {channel,value} of sources) {
    for (const item of value.files) {
      try { await unlink(filePath(channel,item)) }
      catch (error) { if (error.code !== 'ENOENT') throw error }
    }
    await unlink(documentPath(channel))
  }
}
const configured = process.env.MEDIA_LIMIT_MB ?? '250'
export const mediaLimitBytes = Number(configured) * 1024 ** 2
if (!/^\d+$/.test(configured) || !Number.isSafeInteger(mediaLimitBytes) || mediaLimitBytes <= 0)
  throw new Error('MEDIA_LIMIT_MB must be a positive whole number of MiB')

// Считаем реальные файлы, включая ранее загруженные без метаданных о размере.
async function checkSpace(group, old, next, form) {
  const existing = new Map(old.map(item => [item.id,item]))
  const added = next.filter(item => !existing.has(item.id))
  if (!added.length) return
  let total = 0
  for (const item of added) {
    const file = form.get(item.id)
    await validateFile(group,item,file)
    total += file.size
  }
  for (const name of mediaGroups) {
    const retained = name === group
      ? next.filter(item => existing.has(item.id)).map(item => existing.get(item.id))
      : media(name,(await read(name)).value)
    for (const item of retained) {
      total += (await stat(filePath(name,item))).size
      if (total > mediaLimitBytes) throw { status:413 }
    }
  }
  if (total > mediaLimitBytes) throw { status:413 }
}

export async function initializeStorage() {
  await mkdir(root, { recursive:true })
  await migrateAudio()
  const now = new Date().toISOString()
  const list = { id:randomUUID(), name:'Общий список', createdAt:now, updatedAt:now, weighted:false, films:[] }
  const value = { schemaVersion:1, activeListId:list.id, lists:[list] }
  try {
    await writeFile(documentPath('catalog'), JSON.stringify({ revision:randomUUID(), value }), { flag:'wx' })
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}

async function read(group) {
  let raw
  try { raw = await readFile(documentPath(group),'utf8') }
  catch (error) {
    if (group !== 'catalog' && error.code === 'ENOENT') return { revision:'empty' }
    throw error
  }
  const record = JSON.parse(raw)
  if (typeof record.revision !== 'string' || !record.revision) throw new Error('Invalid revision')
  validate(group,record.value)
  return record
}

function parseRequestJson(text) {
  try { return JSON.parse(text) }
  catch { throw { status:400 } }
}

async function readRequestJson(req) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return parseRequestJson(Buffer.concat(chunks).toString('utf8'))
}

async function update(req, group, current) {
  const size = Number(req.headers['content-length'])
  const limit = maxJson + (mediaGroups.includes(group) ? mediaLimitBytes : 0)
  if (!Number.isSafeInteger(size) || size <= 0 || size > limit) throw { status:413 }
  const type = req.headers['content-type'] ?? ''
  requireValid(type.startsWith('multipart/form-data;'))
  const form = await new Request('http://localhost/', {
    body:req, method:'PUT', duplex:'half', headers:{ 'Content-Type':type },
  }).formData()
  const json = form.get('value')
  requireValid(typeof json === 'string' && Buffer.byteLength(json) <= maxJson)
  const value = parseRequestJson(json)
  validate(group,value)
  const old = media(group,current.value)
  const next = media(group,value)
  await checkSpace(group,old,next,form)
  const added = []
  const revision = randomUUID()
  const temp = new URL(revision + '.tmp',root)
  try {
    const seen = new Set()
    for (const item of next) {
      if (seen.has(item.id)) throw { status:400 }
      seen.add(item.id)
      const existing = old.find(entry => entry.id === item.id)
      if (existing) {
        requireValid(existing.name === item.name)
        continue
      }
      const file = form.get(item.id)
      await mkdir(new URL(group + '/',root), { recursive:true })
      const path = filePath(group,item)
      await writeFile(path,file.stream(),{ flag:'wx' })
      added.push(path)
    }
    await writeFile(temp, JSON.stringify({revision,value}), {flag:'wx'})
    await rename(temp,documentPath(group))
  } catch (error) {
    await Promise.allSettled([...added,temp].map(path => unlink(path)))
    throw error
  }
  await Promise.allSettled(old.filter(item => !next.some(entry => entry.id === item.id))
    .map(item => unlink(filePath(group,item))))
  return revision
}

const writing = new Set()
// Между проверкой общего объёма и фиксацией записи другая категория не должна занять место.
let mediaQueue = Promise.resolve()
function save(req, group, current) {
  if (!mediaGroups.includes(group)) return update(req,group,current)
  const result = mediaQueue.then(() => update(req,group,current))
  mediaQueue = result.catch(() => {})
  return result
}
const drafts = new URL('drafts/',root)
const history = new URL('history/',root)

async function readGame(path) {
  try { return JSON.parse(await readFile(path,'utf8')) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
}

async function listDrafts(send) {
  try {
    await mkdir(drafts,{recursive:true})
    const games = []
    for (const name of await readdir(drafts)) {
      if (!/^[a-f0-9-]+\.json$/.test(name)) continue
      const game = await readGame(new URL(name,drafts))
      if (!game || await readGame(new URL(name,history))) continue
      validateGame(game)
      if (!game.championId) games.push(game)
    }
    return send(200,'application/json',JSON.stringify(games))
  } catch { return send(500,'text/plain','Cannot load drafts') }
}

async function storeGame({game,expected,discard}) {
  validateGame(game)
  const name = game.sessionId+'.json'
  const draft = new URL(name,drafts)
  const completed = new URL(name,history)
  if (writing.has(name)) throw {status:409}
  writing.add(name)
  try {
    const current = await readGame(draft)
    if (await readGame(completed) || (current?.rounds.length ?? -1) !== expected) throw {status:409}
    if (discard) {
      requireValid(current && !game.championId)
      return await unlink(draft)
    }
    if (current) {
      const {rounds, ...base} = current
      const {rounds:next,championId,...updated} = game
      requireValid(JSON.stringify(base) === JSON.stringify(updated) &&
        JSON.stringify(rounds) === JSON.stringify(next.slice(0,expected)) &&
        next.length === expected+1)
    } else requireValid(game.mode === 'normal' || game.rounds.length === 0)
    const dir = game.championId ? history : drafts
    await mkdir(dir,{recursive:true})
    const temp = new URL(randomUUID()+'.tmp',dir)
    try {
      await writeFile(temp,JSON.stringify(game),{flag:'wx'})
      await rename(temp,game.championId ? completed : draft)
    } finally { await unlink(temp).catch(() => {}) }
    // После сбоя между публикацией и очисткой приоритет у завершённой игры.
    if (game.championId && current) await unlink(draft)
  } finally { writing.delete(name) }
}

async function completedGames() {
  await mkdir(history,{recursive:true})
  const entries = []
  const finished = new Set()
  for (const name of await readdir(history)) {
    if (!/^[a-f0-9-]+\.json$/.test(name)) continue
    const game = await readGame(new URL(name,history))
    if (!game) continue
    if (game.schemaVersion === 2) validateGame(game)
    else requireValid(game.schemaVersion === 1 && Array.isArray(game.participants))
    requireValid(name === (game.schemaVersion === 1 ? game.id : game.sessionId)+'.json')
    if (game.championId) finished.add(game.sessionId)
    entries.push({name,game})
  }
  return entries.filter(({game}) => finished.has(game.sessionId))
}

async function viewHistory(req, send) {
  try {
    if (req.method === 'GET') {
      const entries = await completedGames()
      return send(200,'application/json',JSON.stringify(entries.map(e => e.game)))
    }
    if (req.method !== 'POST') return send(405,'text/plain','Method not allowed')
    const size = Number(req.headers['content-length'])
    requireValid(req.headers['content-type'] === 'application/json' && size > 0 && size <= maxJson)
    const ids = await readRequestJson(req)
    requireValid(Array.isArray(ids) && ids.length && ids.every(id => typeof id === 'string'))
    // Удаляем только подтверждённые сессии из снимка, включая все раунды v1.
    const selected = new Set(ids)
    const entries = (await completedGames()).filter(e => selected.has(e.game.sessionId))
    if (new Set(entries.map(e => e.game.sessionId)).size !== selected.size)
      return send(409,'text/plain','History changed')
    for (const {name} of entries) await unlink(new URL(name,history))
    return send(200,'application/json','{}')
  } catch (error) {
    return send(error.status ?? 500,'text/plain','History operation failed')
  }
}

async function changeGame(req, send) {
  if (req.method !== 'POST') return send(405,'text/plain','Method not allowed')
  const size = Number(req.headers['content-length'])
  if (!Number.isSafeInteger(size) || size <= 0 || size > 4 * maxJson)
    return send(413,'text/plain','Record too large')
  try {
    requireValid(req.headers['content-type'] === 'application/json')
    const change = await readRequestJson(req)
    requireValid(change && typeof change === 'object')
    await storeGame(change)
    return send(200,'application/json','{}')
  } catch (error) {
    return send(error.status ?? 500,'text/plain','History operation failed')
  }
}

export async function handleStorage(req, path, send) {
  if ((path === '/api/storage/history' && req.method === 'GET') ||
      (path === '/api/storage/history/remove' && req.method === 'POST')) return viewHistory(req,send)
  if (path === '/api/storage/history') return changeGame(req,send)
  if (path === '/api/storage/drafts' && req.method === 'GET') return listDrafts(send)
  const match = /^\/api\/storage\/([a-z]+)(?:\/([a-f0-9-]+))?$/.exec(path)
  if (!match || !groups.includes(match[1]) || legacyChannels.includes(match[1])) return send(404,'text/plain','Not found')
  const [, group, id] = match
  const write = req.method === 'PUT' && !id
  if (!write && req.method !== 'GET') return send(405,'text/plain','Method not allowed')
  if (write && writing.has(group)) return send(409,'text/plain','Busy')
  if (write) writing.add(group)
  try {
    const current = await read(group)
    if (write) {
      if (req.headers['if-match'] !== '"' + current.revision + '"') return send(409,'text/plain','Changed')
      const revision = await save(req,group,current)
      return send(200,'application/json',JSON.stringify({revision}))
    }
    if (!id) return send(200,'application/json',JSON.stringify(current))
    const item = media(group,current.value).find(entry => entry.id === id)
    if (!item) return send(404,'text/plain','Not found')
    return send(200,'application/octet-stream',await readFile(filePath(group,item)))
  } catch (error) {
    return send(error.status ?? 500,'text/plain','Storage operation failed')
  } finally { if (write) writing.delete(group) }
}

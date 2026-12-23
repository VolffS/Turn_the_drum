import { parseAppearance, validImage, storeTheme, type StoredTheme, type Saved } from '../appearanceFormat'
import { channels, emptyAudio, includeFile, type AudioLibrary } from '../audioFiles'
import { browserLimit, galleryBytes, MediaLimitError } from './quota'

async function transaction<T>(name: string, table: string, mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => () => T): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('turn-the-drum-' + name, 1)
    let blocked = false
    request.onblocked = () => { blocked = true; reject(new Error('База занята')) }
    request.onerror = () => reject(request.error)
    request.onupgradeneeded = () => request.result.createObjectStore(table)
    request.onsuccess = () => blocked ? request.result.close() : resolve(request.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(table, mode)
      tx.onabort = () => reject(tx.error)
      try {
        const finish = run(tx.objectStore(table))
        tx.oncomplete = () => {
          try { resolve(finish()) } catch (error) { reject(error) }
        }
      } catch (error) { tx.abort(); reject(error) }
    })
  } finally { db.close() }
}

const legacyKey = 'turn-the-drum.appearance.v1'
let previous: Saved | undefined
let appearanceReady = false
let tracksReady = false

// Две базы IndexedDB делят одну квоту. Повторно проверяем объём под блокировкой
// между вкладками, включая старые записи, где размер ещё не был сохранён.
type Usage = { images:number; audio:number }
const fileBytes = (files:File[]) => files.reduce((total,file) => total + file.size,0)
async function persistedUsage(): Promise<Usage> {
  const images = await transaction('media','appearance','readonly',store => {
    const bytes = store.get('bytes')
    let backgrounds: IDBRequest, centers: IDBRequest
    bytes.onsuccess = () => {
      if (bytes.result !== undefined) return
      backgrounds = store.get('backgrounds')
      centers = store.get('centers')
    }
    return () => bytes.result ?? galleryBytes({backgrounds:backgrounds.result ?? [], centers:centers.result ?? []})
  })
  return transaction('audio','tracks','readonly',store => {
    const shared = store.get('shared')
    const legacy = store.get('spin')
    const old = channels.map(c=>store.get(c))
    return () => ({
      images, audio:shared.result ? fileBytes(shared.result.files) :
        old.reduce((sum,r)=>sum+fileBytes(r.result?.files ?? []),old[0].result ? 0 : legacy.result?.size ?? 0),
    })
  })
}

function withSpace(group:keyof Usage, bytes:number, write:() => Promise<void>) {
  async function commit() {
    const usage = await persistedUsage()
    const total = Object.values(usage).reduce((sum,value) => sum + value,0)
    if (bytes > usage[group] && total - usage[group] + bytes > browserLimit)
      throw new MediaLimitError('Место в медиатеке занято. Обновите страницу и освободите место.')
    await write()
  }
  return navigator.locks ? navigator.locks.request('turn-the-drum-media',commit) : commit()
}

export async function getAppearance(): Promise<Saved | undefined> {
  appearanceReady = false
  previous = await transaction('media', 'appearance', 'readonly', store => {
    const theme = store.get('theme')
    const backgrounds = store.get('backgrounds')
    const centers = store.get('centers')
    return () => {
      if ([theme, backgrounds, centers].every(req => req.result === undefined)) return
      const bg: string[] = backgrounds.result
      const hub: string[] = centers.result
      for (const items of [bg, hub]) {
        if (!Array.isArray(items) || !items.every(src => src && validImage(src)))
          throw new Error('Повреждена галерея')
      }
      const saved: StoredTheme = theme.result
      function image(items: string[], index: number) {
        if (index === -1) return ''
        if (!Number.isInteger(index) || !items[index]) throw new Error('Повреждён выбор изображения')
        return items[index]
      }
      return { backgrounds:bg, centers:hub, theme:parseAppearance(JSON.stringify({
        ...saved, photo:image(bg,saved.photo), image:image(hub,saved.image),
        pointerImage:image([...hub,...bg],saved.pointerImage ?? -1),
      })) }
    }
  })
  if (!previous) {
    const raw = localStorage.getItem(legacyKey)
    if (raw !== null) {
      const theme = parseAppearance(raw)
      const value = { theme, backgrounds:theme.photo ? [theme.photo] : [],
        centers:[...new Set([theme.image,theme.pointerImage].filter(Boolean))] }
      await writeAppearance(value)
      try { localStorage.removeItem(legacyKey) } catch { /* IndexedDB уже содержит оформление. */ }
    }
  }
  appearanceReady = true
  return previous
}

export async function saveAppearance(value: Saved) {
  if (!appearanceReady) throw new Error('Хранилище оформления недоступно')
  await writeAppearance(value)
}

async function writeAppearance({ theme, backgrounds, centers }: Saved) {
  const changed = previous?.backgrounds !== backgrounds || previous?.centers !== centers
  const bytes = galleryBytes({backgrounds,centers})
  const write = () => transaction('media', 'appearance', 'readwrite', store => {
    if (changed) {
      store.put(backgrounds,'backgrounds')
      store.put(centers,'centers')
      store.put(bytes,'bytes')
    }
    store.put(storeTheme({theme,backgrounds,centers}), 'theme')
    return () => { previous = { theme, backgrounds, centers } }
  })
  await (changed ? withSpace('images',bytes,write) : write())
}

type Library = {files:File[]; selected:number}
function library(value: Library | undefined): Library {
  if (value === undefined) return { files:[], selected:-1 }
  const { files, selected } = value
  if (!Array.isArray(files) || !files.every(f => f instanceof File && f.size && f.size <= 50 * 1024 ** 2) ||
      !Number.isInteger(selected) || selected < -1 || selected >= files.length) throw new Error('Повреждена аудиотека')
  return value
}

async function writeTracks(value:AudioLibrary) {
  for (const c of channels) library({files:value.files,selected:value.selected[c]})
  await transaction('audio','tracks','readwrite',store=>{
    store.put(value,'shared')
    for (const name of [...channels,'spin']) store.delete(name)
    return () => {}
  })
}

export async function getTracks():Promise<AudioLibrary> {
  tracksReady = false
  async function load() {
    const {shared,old} = await transaction('audio','tracks','readonly',store=>{
      const shared = store.get('shared')
      const legacy = store.get('spin')
      const old = channels.map(c=>store.get(c))
      return () => ({shared:shared.result as AudioLibrary | undefined,
        old:old.map((r,i)=>r.result === undefined && i===0 && legacy.result !== undefined
          ? {files:[legacy.result],selected:0} : r.result)})
    })
    if (shared !== undefined) {
      if (!shared?.selected) throw new Error('Повреждена аудиотека')
      for (const c of channels) library({files:shared.files,selected:shared.selected[c]})
      return shared
    }
    const result = emptyAudio()
    for (const [i,c] of channels.entries()) {
      const {files,selected} = library(old[i])
      for (const [j,file] of files.entries()) {
        const index = await includeFile(result.files,file)
        if (j===selected) result.selected[c]=index
      }
    }
    if (old.some(Boolean)) {
      // WebKit can invalidate a File backed by a legacy record when that record
      // is deleted. Read the bytes before replacing the old channels atomically.
      for (const [i,file] of result.files.entries()) {
        result.files[i] = new File([await file.arrayBuffer()], file.name,
          { type:file.type, lastModified:file.lastModified })
      }
      await writeTracks(result)
    }
    return result
  }
  const value = await (navigator.locks ? navigator.locks.request('turn-the-drum-media',load) : load())
  tracksReady = true
  return value
}

export async function saveTracks(value:AudioLibrary) {
  if (!tracksReady) throw new Error('Аудиотека недоступна')
  await withSpace('audio',fileBytes(value.files),()=>writeTracks(value))
}

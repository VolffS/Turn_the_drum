import { parseAppearance, validImage, type Appearance, type Saved } from '../appearanceFormat'
import type { Libraries, Library } from '../audioLibrary'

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
        if (!Array.isArray(items) || items.length > 5 || !items.every(src => src && validImage(src)))
          throw new Error('Повреждена галерея')
      }
      const saved: Omit<Appearance,'photo'|'image'> & {photo:number; image:number} = theme.result
      function image(items: string[], index: number) {
        if (index === -1) return ''
        if (!Number.isInteger(index) || !items[index]) throw new Error('Повреждён выбор изображения')
        return items[index]
      }
      return { backgrounds:bg, centers:hub, theme:parseAppearance(JSON.stringify({
        ...saved, photo:image(bg,saved.photo), image:image(hub,saved.image),
      })) }
    }
  })
  if (!previous) {
    const raw = localStorage.getItem(legacyKey)
    if (raw !== null) {
      const theme = parseAppearance(raw)
      appearanceReady = true
      const value = { theme, backgrounds:theme.photo ? [theme.photo] : [], centers:theme.image ? [theme.image] : [] }
      await saveAppearance(value)
      try { localStorage.removeItem(legacyKey) } catch { /* IndexedDB уже содержит оформление. */ }
    }
  }
  appearanceReady = true
  return previous
}

export async function saveAppearance({ theme, backgrounds, centers }: Saved) {
  if (!appearanceReady) throw new Error('Хранилище оформления недоступно')
  await transaction('media', 'appearance', 'readwrite', store => {
    if (previous?.backgrounds !== backgrounds) store.put(backgrounds,'backgrounds')
    if (previous?.centers !== centers) store.put(centers,'centers')
    store.put({ ...theme, photo:backgrounds.indexOf(theme.photo), image:centers.indexOf(theme.image) }, 'theme')
    return () => { previous = { theme, backgrounds, centers } }
  })
}

function library(value: Library | undefined): Library {
  if (value === undefined) return { files:[], selected:-1 }
  const { files, selected } = value
  if (!Array.isArray(files) || files.length > 5 || !files.every(f => f instanceof File && f.size && f.size <= 50 * 1024 ** 2) ||
      !Number.isInteger(selected) || selected < -1 || selected >= files.length) throw new Error('Повреждена аудиотека')
  return value
}

export async function getTracks(): Promise<Libraries> {
  tracksReady = false
  const tracks = await transaction('audio', 'tracks', 'readonly', store => {
    const music = store.get('music')
    const legacy = store.get('spin')
    const mechanics = store.get('mechanics')
    const victory = store.get('victory')
    return () => ({
      music: library(music.result === undefined && legacy.result !== undefined
        ? { files:[legacy.result], selected:0 } : music.result),
      mechanics: library(mechanics.result), victory: library(victory.result),
    })
  })
  tracksReady = true
  return tracks
}

export async function saveTracks(channel: keyof Libraries, value: Library) {
  if (!tracksReady) throw new Error('Аудиотека недоступна')
  await transaction('audio', 'tracks', 'readwrite', store => {
    store.put(library(value), channel)
    if (channel === 'music') store.delete('spin')
    return () => {}
  })
}

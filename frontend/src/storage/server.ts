import { create } from 'zustand'
import { newId } from '../id'
import { parseAppearance, type Appearance } from '../appearanceFormat'
import { emptyAudio, type AudioLibrary } from '../audioFiles'
import { withoutPreset, checkCatalog, type Catalog } from './lists'
import type { Preferences, StorageAdapter } from './types'
import { getServerCapabilities } from './capabilities'
import { useQuota, browserLimit } from './quota'

export const useConnection = create(() => ({ error:'', pending:0 }))
const revisions = new Map<string,string>()
const queues = new Map<string,Promise<void>>()
const offline = 'Не удалось прочитать или сохранить общие данные. Проверьте подключение и доступ к папке data.'
const denied = 'Сервер не разрешает доступ к общим данным.'
const conflict = 'Общие данные изменились в другом окне. Чтобы не затереть их, сохранение остановлено.'
const session = new AbortController()

function stop(message: string): never {
  if (!session.signal.aborted) {
    useConnection.setState({error:message})
    session.abort()
  }
  throw new Error(message)
}

export async function checkConnection() {
  if (session.signal.aborted) return
  const info = await getServerCapabilities()
  if (!info || !info.storageAvailable || info.access !== 'shared') {
    stop(info?.access === 'denied' ? denied : offline)
  }
  const size = info.mediaLimitBytes
  useQuota.setState({limit:size && Number.isSafeInteger(size) && size > 0 ? size : browserLimit})
}

async function request(path: string, form?: FormData | string) {
  if (session.signal.aborted) throw new Error(offline)
  const headers = new Headers({'X-Drum-Storage':'1'})
  if (typeof form === 'string') headers.set('Content-Type','application/json')
  else if (form) {
    const revision = revisions.get(path)
    if (!revision) return stop(offline)
    headers.set('If-Match','"' + revision + '"')
  }
  const response = await fetch('/api/storage/' + path, {
    method:typeof form === 'string' ? 'POST' : form ? 'PUT' : 'GET', body:form, headers, cache:'no-store', redirect:'error',
    signal:AbortSignal.any([session.signal, AbortSignal.timeout(form || path.includes('/') ? 120000 : 10000)]),
  }).catch(() => stop(offline))
  if (!response.ok) return stop(response.status === 409 ? conflict : response.status === 403 ? denied :
    response.status === 413 ? 'Превышен лимит медиатеки или размер запроса. Обновите данные и освободите место.' : offline)
  return response
}

async function read<T>(group: string, rememberRevision = true): Promise<T | undefined> {
  const {revision,value} = await (await request(group)).json().catch(() => stop(offline))
  if (!revision) return stop(offline)
  if (rememberRevision) revisions.set(group,revision)
  return value
}

// Последовательность записи важна для ползунков, списков и выбора трека.
function write(group: string, prepare: (form: FormData) => unknown) {
  useConnection.setState(s => ({ pending:s.pending + 1 }))
  const work = (queues.get(group) ?? Promise.resolve()).then(async () => {
    const form = new FormData()
    const value = await prepare(form)
    form.set('value',JSON.stringify(value))
    const {revision} = await (await request(group,form)).json()
    if (!revision) return stop(offline)
    revisions.set(group,revision)
  }).catch(() => stop(offline)).finally(() => {
    useConnection.setState(s => ({ pending:s.pending - 1 }))
  })
  queues.set(group,work)
  return work
}

type Entry = { id:string; name:string }
type Gallery = {
  theme: Omit<Appearance,'photo'|'image'> & {photo:number; image:number}
  backgrounds: Entry[]
  centers: Entry[]
}
const images = new Map<string,Entry>()
const tracks = new WeakMap<File,Entry>()

async function loadImage(item: Entry, group: string) {
  const blob = await (await request('appearance/' + item.id)).blob()
  const src = await new Promise<string>((resolve,reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob.slice(0,blob.size,item.name.endsWith('.gif') ? 'image/gif' : 'image/webp'))
  })
  images.set(group + src,item)
  return src
}

async function loadLibrary(): Promise<AudioLibrary> {
  const saved = await read<{ files:Entry[]; selected:AudioLibrary['selected'] }>('audio')
  if (!saved) return emptyAudio()
  const files: File[] = []
  for (const entry of saved.files) {
    const blob = await (await request('audio/' + entry.id)).blob()
    const ext = entry.name.split('.').pop()!.toLowerCase()
    const file = new File([blob],entry.name,{type:'audio/' + (ext === 'mp3' ? 'mpeg' : ext === 'm4a' ? 'mp4' : ext)})
    tracks.set(file,entry)
    files.push(file)
  }
  return { files, selected:saved.selected }
}

let catalog: Catalog
async function getCatalog() {
  if (!catalog) catalog = checkCatalog((await read<Catalog>('catalog'))!)
  return catalog
}
function saveCatalog(next: Catalog) {
  catalog = checkCatalog(next)
  return write('catalog',() => next)
}

export const server: StorageAdapter = {
  async getHistory() {
    return (await request('history')).json()
  },
  async removeHistory(ids) {
    useConnection.setState(s => ({pending:s.pending+1}))
    try { await request('history/remove',JSON.stringify(ids)) }
    finally { useConnection.setState(s => ({pending:s.pending-1})) }
  },
  async getDrafts() {
    return (await request('drafts')).json()
  },
  async changeGame(change) {
    useConnection.setState(s => ({ pending:s.pending+1 }))
    try { await request('history',JSON.stringify(change)) }
    finally { useConnection.setState(s => ({ pending:s.pending-1 })) }
  },
  context:{mode:'server',scopeId:'shared'},
  async getLists() { return (await getCatalog()).lists },
  async getList(id) {
    const data = await getCatalog()
    const list = data.lists.find(item => item.id === (id ?? data.activeListId))
    if (!list) throw new Error('Список не найден')
    return list
  },
  async saveList(list, select = false) {
    const data = await getCatalog()
    const lists = data.lists.slice()
    const index = lists.findIndex(item => item.id === list.id)
    if (index < 0) lists.push(list)
    else lists[index] = list
    return saveCatalog({...data,lists,activeListId:select ? list.id : data.activeListId})
  },
  async selectList(id) { return saveCatalog({...await getCatalog(),activeListId:id}) },
  async unlinkPreset(name) { return saveCatalog(withoutPreset(await getCatalog(),name)) },
  async deleteList(id) {
    const data = await getCatalog()
    const lists = data.lists.filter(item => item.id !== id)
    if (!lists.length) throw new Error('Нельзя удалить единственный список')
    return saveCatalog({...data,lists,activeListId:data.activeListId === id ? lists[0].id : data.activeListId})
  },
  getSettings<K extends keyof Preferences>(group:K,options?: { readonly: boolean }) { return read<Preferences[K]>(group,!options?.readonly) },
  saveSettings(group,value) { return write(group,() => value) },
  async getAppearance() {
    try {
      const data = await read<Gallery>('appearance')
      if (!data) return
      const backgrounds = await Promise.all(data.backgrounds.map(item => loadImage(item,'bg')))
      const centers = await Promise.all(data.centers.map(item => loadImage(item,'hub')))
      const theme = parseAppearance(JSON.stringify({...data.theme,
        photo:backgrounds[data.theme.photo] ?? '', image:centers[data.theme.image] ?? '',
      }))
      return { theme, backgrounds, centers }
    } catch { return stop(offline) }
  },
  saveAppearance({ theme, backgrounds, centers }) {
    return write('appearance',async form => {
      const keep = new Map<string,Entry>()
      async function entry(src:string, group:string) {
        const key = group + src
        let item = images.get(key)
        if (!item) {
          const blob = await (await fetch(src)).blob()
          item = {id:newId(),name:group + (blob.type === 'image/gif' ? '.gif' : '.webp')}
          form.append(item.id,blob,item.name)
        }
        keep.set(key,item)
        return item
      }
      const result = {
        theme:{ ...theme, photo:backgrounds.indexOf(theme.photo), image:centers.indexOf(theme.image) },
        backgrounds:await Promise.all(backgrounds.map(src => entry(src,'bg'))),
        centers:await Promise.all(centers.map(src => entry(src,'hub'))),
      }
      images.clear()
      keep.forEach((value,key) => images.set(key,value))
      return result
    })
  },
  async getTracks() {
    try {
      return await loadLibrary()
    } catch { return stop(offline) }
  },
  saveTracks(library) {
    return write('audio',form => ({
      selected:library.selected,
      files:library.files.map(file => {
        let item = tracks.get(file)
        if (!item) {
          item = {id:newId(),name:file.name}
          form.append(item.id,file)
          tracks.set(file,item)
        }
        return item
      }),
    }))
  },
}

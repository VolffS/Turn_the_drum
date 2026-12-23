import { create } from 'zustand'
import { parseEffects, parsePointer, parseRim } from './appearanceFormat'
import { includeFile } from './audioFiles'
import { storage } from './storage'
import { useAppearance, parseAppearance, flushAppearance, type Appearance } from './appearance'
import { commit, validate, useTrack, type Channel } from './audioLibrary'
import { globalStyle, rememberStyle } from './globalStyle'
import { levels, parseClickOffset, useSound, changeSound, stopPreview, type Levels } from './wheelAudio'
import { checkAddition, imageBytes, MB } from './storage/quota'

const channels: Channel[] = ['music','mechanics','victory']
type AudioMap<T> = Record<Channel,T>
export type Preset = {
  name:string
  theme:Appearance
  sound:Levels
  audio:AudioMap<string>
}

// Stable content keys even on LAN origins without crypto.subtle. Not used for security.
function key(data:string | Uint8Array) {
  if (!data.length) return ''
  let a = 2166136261, b = 5381
  for (let i=0;i<data.length;i++) {
    const n = typeof data === 'string' ? data.charCodeAt(i) : data[i]
    a = Math.imul(a ^ n,16777619)
    b = Math.imul(b,33) ^ n
  }
  return [a,b].map(n => (n >>> 0).toString(16).padStart(8,'0')).join('') + '-' + data.length
}
const keys = new WeakMap<File,string>()
async function fileKey(file:File) {
  const id = keys.get(file) ?? key(new Uint8Array(await file.arrayBuffer()))
  keys.set(file,id)
  return id
}

type Removal = { field:'photo'|'image'; src:string } | { file:File }

export async function confirmRemoval(target:Removal) {
  try {
    // Checking references must not advance the revision used by the open editor.
    const {items} = await storage.getSettings('presets',{readonly:true}) ?? {items:[]}
    let affected:Preset[]
    if ('file' in target) {
      const id = await fileKey(target.file)
      affected = items.filter(p => channels.some(c => p.audio[c] === id))
      const tracks = useTrack.getState()
      const labels = {music:'музыка',mechanics:'щелчки',victory:'победа'}
      const roles = channels.filter(c=>tracks.files[tracks.selected[c]] === target.file).map(c=>labels[c])
      const details = [
        roles.length ? 'Сбросится выбор звука ('+roles.join(', ')+').' : '',
        affected.length ? 'Перестанут загружаться пресеты '+affected.map(p=>'«'+p.name+'»').join(', ')+'.' : '',
      ].filter(Boolean)
      return window.confirm(['Удалить «'+target.file.name+'» из общей аудиотеки?',...details].join('\n'))
    } else {
      const id = key(target.src)
      const gallery = useAppearance.getState()
      const other = target.field === 'image' ? gallery.backgrounds : gallery.centers
      const lastCopy = !other.includes(target.src)
      affected = items.filter(p => p.theme[target.field] === id || (lastCopy && p.theme.pointerImage === id))
      if (!affected.length && lastCopy && gallery.theme.pointerImage === target.src)
        return window.confirm('Удалить изображение указателя? Вместо него появится «Капля».')
    }
    if (!affected.length) return true
    const names = affected.map(p => '«'+p.name+'»').join(', ')
    return window.confirm('Файл используется в '+(affected.length === 1 ? 'пресете ' : 'пресетах ')+names+
      '. После удаления применить или экспортировать '+(affected.length === 1 ? 'его' : 'их')+
      ' без этого файла не получится.\n\nУдалить файл?')
  } catch {
    window.alert('Не удалось проверить, где используется файл. Удаление отменено.')
    return false
  }
}

function same<T extends object>(a:T,b:T) {
  return (Object.keys(a) as (keyof T)[]).every(k => a[k] === b[k])
}

export function appearanceDiffers(theme:Appearance,target:Appearance) {
  const {photo,image,pointerImage,...style} = theme
  return !same(style,target) ||
    (theme.pointer === 'custom' && key(pointerImage) !== target.pointerImage) ||
    (theme.background === 'custom' && key(photo) !== target.photo) ||
    (theme.center === 5 && key(image) !== target.image)
}

export async function capture(name:string) {
  const {theme} = useAppearance.getState()
  const tracks = useTrack.getState()
  const audio = {} as AudioMap<string>
  for (const c of channels) {
    const file = tracks.files[tracks.selected[c]]
    audio[c] = file ? await fileKey(file) : ''
  }
  return {name, sound:useSound.getState(), audio,
    theme:{...theme,photo:theme.background === 'custom' ? key(theme.photo) : '',
      pointerImage:key(theme.pointerImage),image:theme.center === 5 ? key(theme.image) : ''}}
}

type Bundle = {theme:Appearance; files:Partial<AudioMap<File>>}
const missing = 'Файл пресета удалён. Верните его в медиатеку или импортируйте пресет с файлами.'
export function resolveTheme(p:Preset, incoming?:Bundle) {
  const gallery = useAppearance.getState()
  function find(list:string[],id:string,src?:string) {
    if (!id) return ''
    if (src && key(src) === id) return src
    const saved = list.find(x => key(x) === id)
    if (!saved) throw new Error(missing)
    return saved
  }
  return {...p.theme,
    pointerImage:find([...gallery.centers,...gallery.backgrounds],p.theme.pointerImage,incoming?.theme.pointerImage),
    photo:find(gallery.backgrounds,p.theme.photo,incoming?.theme.photo),
    image:find(gallery.centers,p.theme.image,incoming?.theme.image)}
}

async function resolve(p:Preset, incoming?:Bundle) {
  const theme = resolveTheme(p,incoming)
  const tracks = useTrack.getState()
  const files:Bundle['files'] = {}
  for (const c of channels) {
    const id = p.audio[c]
    if (!id) continue
    for (const f of tracks.files) {
      if (f.size === Number(id.split('-')[1]) && await fileKey(f) === id) { files[c]=f; break }
    }
    files[c] ??= incoming?.files[c]
    if (!files[c]) throw new Error(missing)
  }
  return {theme,files}
}

export const usePresets = create(() => ({
  items:undefined as Preset[] | undefined,
  editing:undefined as Preset | undefined,
  saving:false,
  warning:'',
}))

let pendingRead:Promise<Preset[]> | undefined
export function readPresets() {
  pendingRead ??= loadPresets().finally(()=>{pendingRead = undefined})
  return pendingRead
}

async function loadPresets() {
  usePresets.setState({items:undefined})
  const data = await storage.getSettings('presets')
  const items = (data?.items ?? []).map(({name,theme,sound,audio}) => ({
    name,theme:{...theme,...parseEffects(theme),...parsePointer(theme),...parseRim(theme)},
    sound:{...sound,clickOffset:parseClickOffset(sound.clickOffset)},audio,
  }))
  usePresets.setState({items})
  return items
}

// Keep the initial version for “Сбросить оформление”. The library holds live values.
export function startEditing(editing?:Preset) {
  usePresets.setState({editing})
}

let pendingSave:Promise<void> | undefined
let changed = false
let mediaChanged = false

export function flushPresets() { return pendingSave }

function scheduleSave(media:boolean) {
  const {editing} = usePresets.getState()
  if (!editing) return
  changed = true
  mediaChanged ||= media
  if (pendingSave) return
  usePresets.setState({saving:true})
  pendingSave = Promise.resolve().then(async()=>{
    // Merge slider events that arrive while a previous write is in flight.
    while (changed) {
      changed = false
      const {items} = usePresets.getState()
      const current = items?.find(item=>item.name === editing.name)
      if (!current || !items) throw new Error()
      const captureMedia = mediaChanged
      mediaChanged = false
      const updated = captureMedia ? await capture(editing.name) : {...current,sound:useSound.getState()}
      if (captureMedia) {
        await flushAppearance()
        if (useAppearance.getState().warning) throw new Error()
      }
      const next = items.map(item=>item === current ? updated : item)
      await storage.saveSettings('presets',{items:next})
      usePresets.setState({items:next,warning:''})
    }
  }).catch(()=>{
    changed = false
    mediaChanged = true
    usePresets.setState({warning:'Не удалось сохранить пресет «'+editing.name+'». Проверьте хранилище.'})
  }).finally(()=>{
    pendingSave = undefined
    usePresets.setState({saving:false})
  })
}

export function watchPresetChanges() {
  useAppearance.subscribe((next,prev)=>{
    if (next.theme !== prev.theme) scheduleSave(true)
  })
  useSound.subscribe(()=>scheduleSave(false))
  useTrack.subscribe((next,prev)=>{
    if (channels.some(c=>next.files[next.selected[c]] !== prev.files[prev.selected[c]])) scheduleSave(true)
  })
}

async function restorePreset(preset:Preset) {
  const result = await resolve(preset)
  const {files,selected} = useTrack.getState()
  const next = {...selected}
  for (const channel of channels) {
    const file = result.files[channel]
    next[channel] = file ? files.indexOf(file) : -1
  }
  stopPreview()
  useAppearance.setState({theme:result.theme})
  useTrack.setState({selected:next})
  useSound.setState(preset.sound)
  levels()
  startEditing(preset)
}

function restoreGlobalStyle() {
  if (!globalStyle) return
  stopPreview()
  useAppearance.setState({theme:globalStyle.theme})
  useTrack.setState({selected:globalStyle.tracks.selected})
  useSound.setState(globalStyle.sound)
  levels()
}

export async function activatePreset(name?:string) {
  await flushPresets()
  startEditing()
  stopPreview()
  if (!name) {
    if (globalStyle) restoreGlobalStyle()
    rememberStyle()
    return ''
  }
  // Keep the previous theme visible while resolving media for the next list.
  if (!globalStyle) {
    const {files,selected} = useTrack.getState()
    rememberStyle({theme:useAppearance.getState().theme, sound:useSound.getState(), tracks:{files,selected}})
  }
  try {
    const preset = (await readPresets()).find(item => item.name === name)
    if (!preset) throw new Error()
    await restorePreset(preset)
    return ''
  } catch {
    restoreGlobalStyle()
    return 'Пресет «'+name+'» или его файлы недоступны. Временно используются глобальные настройки.'
  }
}

export async function apply(p:Preset,incoming?:Bundle) {
  const {theme,files} = await resolve(p,incoming)
  const gallery = useAppearance.getState()
  let bytes = theme.photo && !gallery.backgrounds.includes(theme.photo) ? imageBytes(theme.photo) : 0
  if (theme.image && !gallery.centers.includes(theme.image)) bytes += imageBytes(theme.image)
  if (theme.pointerImage && theme.pointerImage !== theme.image && theme.pointerImage !== theme.photo &&
      !gallery.centers.includes(theme.pointerImage) && !gallery.backgrounds.includes(theme.pointerImage))
    bytes += imageBytes(theme.pointerImage)
  const tracks = useTrack.getState()
  const list = [...tracks.files]
  const selected = {...tracks.selected}
  for (const c of channels) {
    const f = files[c]
    selected[c] = f ? await includeFile(list,f) : -1
  }
  for (const f of list.slice(tracks.files.length)) bytes += f.size
  checkAddition(bytes)
  startEditing()
  stopPreview()
  gallery.change(theme)
  await flushAppearance()
  if (useAppearance.getState().warning) throw new Error(useAppearance.getState().warning)
  if (!same(tracks.selected,selected) && !await commit({files:list,selected}))
    throw new Error(useTrack.getState().warning)
  await changeSound(p.sound)
}

// Versioned JSON header followed by raw audio, avoiding large base64 copies of tracks.
export async function download(p:Preset) {
  const {theme,files} = await resolve(p)
  const parts:File[] = []
  const audio = channels.map(c => {
    const file = files[c]
    if (!file) return null
    const reference = parts.indexOf(file)
    if (reference >= 0) return {reference}
    parts.push(file)
    return {name:file.name,size:file.size}
  })
  const header = new TextEncoder().encode(JSON.stringify({name:p.name,sound:p.sound,theme,audio,format:'drum-3'}))
  const length = new DataView(new ArrayBuffer(4))
  length.setUint32(0,header.length)
  const url = URL.createObjectURL(new Blob([length,header,...parts]))
  const link = document.createElement('a')
  link.download = p.name + '.drum'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),30000)
}

export async function unpack(file:File):Promise<{theme:Appearance; preset?:undefined; files?:undefined} | (Bundle & {preset:Preset})> {
  const legacy = /\.json$/i.test(file.name)
  const length = legacy ? file.size : new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0)
  let offset = legacy ? 0 : 4
  // Up to three base64-encoded images of 10 MiB each.
  if (length > 42000000 || length + offset > file.size) throw new Error()
  const text = await file.slice(offset,offset+length).text()
  offset += length
  const data = legacy ? null : JSON.parse(text)
  const theme = parseAppearance(legacy ? text : JSON.stringify(data.theme))
  for (const src of new Set([theme.image,theme.photo,theme.pointerImage])) {
    if (!src) continue
    const img = new Image()
    img.src = src
    await img.decode()
    if (Math.max(img.width,img.height) > (src.startsWith('data:image/gif') ? 4096 : 1920)) throw new Error()
  }
  if (legacy) return {theme}
  if (!['drum-1','drum-2','drum-3'].includes(data.format) || !Array.isArray(data.audio) || data.audio.length !== 3 ||
      typeof data.name !== 'string' || !data.name.trim() || data.name.length > 60) throw new Error()
  const {muted,volume,music,mechanics,victory} = data.sound
  if (typeof muted !== 'boolean' ||
      ![volume,music,mechanics,victory].every(x => Number.isInteger(x) && x>=0 && x<=100)) throw new Error()
  if ((theme.background !== 'custom' && theme.photo) || (theme.center !== 5 && theme.image)) throw new Error()
  const files:Bundle['files'] = {}
  const audio = {} as AudioMap<string>
  const parts:File[] = []
  for (const [i,c] of channels.entries()) {
    const entry = data.audio[i]
    audio[c]=''
    if (entry === null) continue
    if (data.format !== 'drum-1' && Number.isInteger(entry.reference)) {
      const file = parts[entry.reference]
      if (!file) throw new Error()
      files[c]=file
      audio[c]=await fileKey(file)
      continue
    }
    const {name,size} = entry
    if (typeof name !== 'string' || name.length>512 || !Number.isInteger(size) ||
        size<=0 || size>50*MB || offset+size>file.size) throw new Error()
    const ext = name.split('.').pop()!.toLowerCase()
    const mime = ext === 'mp3' ? 'mpeg' : ext === 'm4a' ? 'mp4' : ext
    const f = new File([file.slice(offset,offset+size)],name,{type:'audio/'+mime})
    await validate(f)
    parts.push(f)
    offset += size
    files[c]=f
    audio[c]=await fileKey(f)
  }
  if (offset !== file.size) throw new Error()
  const preset:Preset = {name:data.name.trim(),
    sound:{muted,volume,music,mechanics,victory,clickOffset:parseClickOffset(data.sound.clickOffset)},audio,
    theme:{...theme,photo:key(theme.photo),image:key(theme.image),pointerImage:key(theme.pointerImage)}}
  return {preset,theme,files}
}

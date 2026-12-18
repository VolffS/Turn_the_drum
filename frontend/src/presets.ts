import { includeFile } from './audioFiles'
import { storage } from './storage'
import { useAppearance, parseAppearance, flushAppearance, type Appearance } from './appearance'
import { commit, validate, useTrack, type Channel } from './audioLibrary'
import { useSound, changeSound, stopPreview, type Levels } from './wheelAudio'
import { currentSpin, applySpin, type Settings } from './spinSettings'
import { checkAddition, imageBytes, MB } from './storage/quota'

const channels: Channel[] = ['music','mechanics','victory']
type AudioMap<T> = Record<Channel,T>
export type Preset = {
  name:string
  theme:Appearance
  spin:Settings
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
      affected = items.filter(p => p.theme[target.field] === id)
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
  const {photo,image,...style} = theme
  return !same(style,target) ||
    (theme.background === 'custom' && key(photo) !== target.photo) ||
    (theme.center === 5 && key(image) !== target.image)
}

export async function differs(p:Preset) {
  const {theme} = useAppearance.getState()
  const tracks = useTrack.getState()
  if (!same(p.spin,currentSpin()) || !same(p.sound,useSound.getState())) return true
  for (const c of channels) {
    const file = tracks.files[tracks.selected[c]]
    if ((file ? await fileKey(file) : '') !== p.audio[c]) return true
  }
  return appearanceDiffers(theme,p.theme)
}

export async function capture(name:string) {
  const {theme} = useAppearance.getState()
  const tracks = useTrack.getState()
  const audio = {} as AudioMap<string>
  for (const c of channels) {
    const file = tracks.files[tracks.selected[c]]
    audio[c] = file ? await fileKey(file) : ''
  }
  return {name, spin:currentSpin(), sound:useSound.getState(), audio,
    theme:{...theme,photo:theme.background === 'custom' ? key(theme.photo) : '',
      image:theme.center === 5 ? key(theme.image) : ''}}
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

export async function apply(p:Preset,incoming?:Bundle) {
  const {theme,files} = await resolve(p,incoming)
  const gallery = useAppearance.getState()
  let bytes = theme.photo && !gallery.backgrounds.includes(theme.photo) ? imageBytes(theme.photo) : 0
  if (theme.image && !gallery.centers.includes(theme.image)) bytes += imageBytes(theme.image)
  const tracks = useTrack.getState()
  const list = [...tracks.files]
  const selected = {...tracks.selected}
  for (const c of channels) {
    const f = files[c]
    selected[c] = f ? await includeFile(list,f) : -1
  }
  for (const f of list.slice(tracks.files.length)) bytes += f.size
  checkAddition(bytes)
  stopPreview()
  gallery.change(theme)
  await flushAppearance()
  if (useAppearance.getState().warning) throw new Error(useAppearance.getState().warning)
  if (!same(tracks.selected,selected) && !await commit({files:list,selected}))
    throw new Error(useTrack.getState().warning)
  await applySpin(p.spin)
  changeSound(p.sound)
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
  const header = new TextEncoder().encode(JSON.stringify({...p,theme,audio,format:'drum-2'}))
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
  if (length > 28000000 || length + offset > file.size) throw new Error()
  const text = await file.slice(offset,offset+length).text()
  offset += length
  const data = legacy ? null : JSON.parse(text)
  const theme = parseAppearance(legacy ? text : JSON.stringify(data.theme))
  for (const src of [theme.image,theme.photo]) {
    if (!src) continue
    const img = new Image()
    img.src = src
    await img.decode()
    if (Math.max(img.width,img.height) > (src.startsWith('data:image/gif') ? 4096 : 1920)) throw new Error()
  }
  if (legacy) return {theme}
  if (!['drum-1','drum-2'].includes(data.format) || !Array.isArray(data.audio) || data.audio.length !== 3 ||
      typeof data.name !== 'string' || !data.name.trim() || data.name.length > 60) throw new Error()
  const {random,fixed,min,max,split} = data.spin
  const {muted,volume,music,mechanics,victory} = data.sound
  if (typeof random !== 'boolean' || !Number.isInteger(split) || split<0 || split>9 ||
      ![fixed,min,max].every(x => typeof x === 'string' && /^\d+$/.test(x) && +x>=1 && +x<=120) ||
      +min>+max || typeof muted !== 'boolean' ||
      ![volume,music,mechanics,victory].every(x => Number.isInteger(x) && x>=0 && x<=100)) throw new Error()
  if ((theme.background !== 'custom' && theme.photo) || (theme.center !== 5 && theme.image)) throw new Error()
  const files:Bundle['files'] = {}
  const audio = {} as AudioMap<string>
  const parts:File[] = []
  for (const [i,c] of channels.entries()) {
    const entry = data.audio[i]
    audio[c]=''
    if (entry === null) continue
    if (data.format === 'drum-2' && Number.isInteger(entry.reference)) {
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
  const preset:Preset = {name:data.name.trim(),spin:{random,fixed,min,max,split},
    sound:{muted,volume,music,mechanics,victory},audio,
    theme:{...theme,photo:key(theme.photo),image:key(theme.image)}}
  return {preset,theme,files}
}

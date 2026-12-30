import { parseAppearance, type Appearance } from './appearanceFormat'
import { channels, maxAudioBytes, validate, type Channel } from './audioFiles'
import { parseClickOffset, type Levels } from './soundFormat'

export type AudioMap<T> = Record<Channel,T>
export type Preset = {
  name:string
  theme:Appearance
  sound:Levels
  audio:AudioMap<string>
}

// Stable content keys even on LAN origins without crypto.subtle. Not used for security.
export function key(data:string | Uint8Array) {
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
export async function fileKey(file:File) {
  const id = keys.get(file) ?? key(new Uint8Array(await file.arrayBuffer()))
  keys.set(file,id)
  return id
}

export type Bundle = {theme:Appearance; files:Partial<AudioMap<File>>}

export function pack(p:Preset, {theme,files}:Bundle) {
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
  return new Blob([length,header,...parts])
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
        size<=0 || size>maxAudioBytes || offset+size>file.size) throw new Error()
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

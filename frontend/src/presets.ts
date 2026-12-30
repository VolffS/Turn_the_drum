import { create } from 'zustand'
import { parseEffects, parsePointer, parseRim } from './appearanceFormat'
import { channels, includeFile } from './audioFiles'
import { storage } from './storage'
import { useAppearance, flushAppearance, type Appearance } from './appearance'
import { commit, useTrack } from './audioLibrary'
import { globalStyle, rememberStyle } from './globalStyle'
import { levels, useSound, changeSound, stopPreview } from './wheelAudio'
import { checkAddition, imageBytes } from './storage/quota'
import { fileKey, key, pack, type AudioMap, type Bundle, type Preset } from './presetFormat'
import { parseClickOffset } from './soundFormat'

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
  const bundle = await resolve(p)
  const url = URL.createObjectURL(pack(p,bundle))
  const link = document.createElement('a')
  link.download = p.name + '.drum'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),30000)
}

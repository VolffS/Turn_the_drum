import { create } from 'zustand'
import { globalStyle } from './globalStyle'
import { storage } from './storage'
import { checkAddition, galleryBytes, MediaLimitError } from './storage/quota'
import { defaults, validImage, type Appearance, type Saved } from './appearanceFormat'
export { defaults, parseAppearance, type Appearance } from './appearanceFormat'

let pending = Promise.resolve()
function resetMissingPointer(theme:Appearance, backgrounds:string[], centers:string[]) {
  if (theme.pointerImage && !centers.includes(theme.pointerImage) && !backgrounds.includes(theme.pointerImage)) {
    theme.pointerImage = ''
    theme.pointer = 'drop'
  }
}
export function flushAppearance() { return pending }
function save({ theme, backgrounds, centers }: Saved) {
  if (globalStyle) {
    const saved = {...globalStyle.theme}
    resetMissingPointer(saved,backgrounds,centers)
    if (saved.photo && !backgrounds.includes(saved.photo)) {
      saved.photo = ''
      if (saved.background === 'custom') saved.background = 'plain'
    }
    if (saved.image && !centers.includes(saved.image)) {
      saved.image = ''
      if (saved.center === 5) saved.center = 0
    }
    globalStyle.theme = theme = saved
  }
  pending = pending.then(() => storage.saveAppearance({ theme, backgrounds, centers }))
    .catch(error => { useAppearance.setState({ warning:error instanceof MediaLimitError ?
      error.message : 'Оформление изменено только в этой вкладке.' }) })
}

export async function restoreAppearance() {
  try {
    const saved = await storage.getAppearance()
    if (saved) useAppearance.setState(saved)
  } catch {
    useAppearance.setState({warning:'Не удалось открыть хранилище оформления.'})
  }
}

export const useAppearance = create<Saved & {
  pendingUploads: number
  warning: string
  change: (patch: Partial<Appearance>, additions?: string[]) => void
  remove: (center: boolean, src: string) => void
}>((set, get) => ({
  pendingUploads:0, theme: defaults, backgrounds:[], centers:[], warning: '',
  change(patch, additions = []) {
    const prev = get()
    const theme = { ...prev.theme, ...patch }
    const include = (list: string[], src: string, extra?: string[]) => {
      if (!extra?.length && (!src || list.includes(src))) return list
      return [...new Set([...list,...(extra ?? []),src].filter(Boolean))]
    }
    const backgrounds = include(prev.backgrounds, theme.photo, patch.photo ? additions : undefined)
    const hub = include(prev.centers, theme.image, patch.image ? additions : undefined)
    const centers = backgrounds.includes(theme.pointerImage) ? hub : include(hub,theme.pointerImage)
    if (backgrounds !== prev.backgrounds || centers !== prev.centers)
      checkAddition(galleryBytes({backgrounds,centers}) - galleryBytes(prev))
    set({ theme, backgrounds, centers, warning:'' })
    if (!globalStyle || backgrounds !== prev.backgrounds || centers !== prev.centers) save(get())
  },
  remove(center,src) {
    const prev = get()
    const theme = { ...prev.theme }
    if (center && theme.image === src) {
      theme.image = ''
      if (theme.center === 5) theme.center = 0
    }
    if (!center && theme.photo === src) {
      theme.photo = ''
      if (theme.background === 'custom') theme.background = 'plain'
    }
    const group = center ? 'centers' : 'backgrounds'
    const remaining = prev[group].filter(item => item !== src)
    resetMissingPointer(theme,center ? prev.backgrounds : remaining,center ? remaining : prev.centers)
    set({ theme, [group]:remaining, warning:'' })
    save(get())
  },
}))

export async function prepareImage(file: File, center: boolean) {
  if (!['image/jpeg','image/webp','image/png','image/gif'].includes(file.type) || file.size > 10 * 1024 ** 2)
    throw new Error('Выберите PNG, JPEG, WebP или GIF до 10 МБ.')
  if (file.type === 'image/gif') {
    // Canvas сохранил бы только один кадр.
    const src = await new Promise<string>((resolve,reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })
    if (!validImage(src)) throw new Error('Некорректный GIF.')
    const img = new Image()
    img.src = src
    await img.decode()
    if (Math.max(img.width,img.height) > 4096) throw new Error('Размер GIF не должен превышать 4096 пикселей по каждой стороне.')
    return src
  }
  const bitmap = await createImageBitmap(file)
  try {
    const { width, height } = bitmap
    const side = Math.min(width, height)
    const scale = Math.min(1, 1920 / Math.max(width,height))
    const canvas = document.createElement('canvas')
    canvas.width = center ? Math.min(side,512) : Math.max(1, Math.round(width * scale))
    canvas.height = center ? canvas.width : Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')!
    if (center) ctx.drawImage(bitmap,(width-side)/2,(height-side)/2,side,side,0,0,canvas.width,canvas.height)
    else ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    const result = canvas.toDataURL('image/webp',0.85)
    if (!validImage(result)) throw new Error('Не удалось сжать изображение. Выберите файл поменьше.')
    return result
  } finally { bitmap.close() }
}

export function themeStyle(theme: Appearance) {
  const { accent, background, photo } = theme
  const [r,g,b] = [1,3,5].map(i => parseInt(accent.slice(i,i+2),16))
  return {
    '--accent': accent,
    '--ink': r*0.299 + g*0.587 + b*0.114 > 148 ? '#101217' : '#fff',
    backgroundImage: background === 'custom'
      ? 'linear-gradient(#0c1019aa,#0c1019cc),url(' + photo + ')' : undefined,
  }
}

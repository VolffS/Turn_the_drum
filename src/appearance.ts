import { create } from 'zustand'

export type Appearance = {
  accent: string
  background: 'plain' | 'stars' | 'custom'
  photo: string
  center: number
  image: string
  chances: boolean
  ticks: boolean
}

export const defaults: Appearance = {
  accent: '#397ff4', background: 'plain', photo: '', center: 0, image: '', chances: true, ticks: true,
}
const key = 'turn-the-drum.appearance.v1'
const validImage = (value: unknown) => typeof value === 'string' && (!value ||
  (value.length < 2100000 && /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(value)) ||
  (value.length <= 13981038 && /^data:image\/gif;base64,R0lGOD[ld]h[A-Za-z0-9+/]+=*$/.test(value)))

export function parseAppearance(text: string): Appearance {
  const { accent, background, photo, center, image, chances, ticks } = JSON.parse(text)
  if (typeof accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(accent) ||
      !['plain','stars','custom'].includes(background) || !validImage(photo) ||
      (background === 'custom' && !photo) || !validImage(image) ||
      !Number.isInteger(center) || center < 0 || center > 5 || (center === 5 && !image) ||
      typeof chances !== 'boolean' || typeof ticks !== 'boolean') throw new Error('Некорректный пресет')
  return { accent, background, photo, center, image, chances, ticks }
}

type Galleries = { backgrounds: string[]; centers: string[] }
type Saved = Galleries & { theme: Appearance }
let database: IDBDatabase | undefined
const failure = 'Браузер не смог сохранить оформление. Изменения доступны только в этой вкладке.'

// Храним выбор отдельно, чтобы смена цвета не перезаписывала все изображения.
function save(state: Saved, previous?: Saved) {
  const { theme, backgrounds, centers } = state
  const warn = () => useAppearance.setState({ warning: failure })
  try {
    if (!database) return warn()
    const tx = database.transaction('appearance','readwrite')
    tx.onabort = warn
    const store = tx.objectStore('appearance')
    if (previous?.backgrounds !== backgrounds) store.put(backgrounds,'backgrounds')
    if (previous?.centers !== centers) store.put(centers,'centers')
    store.put({ ...theme, photo:backgrounds.indexOf(theme.photo), image:centers.indexOf(theme.image) }, 'theme')
    tx.oncomplete = () => {
      try { localStorage.removeItem(key) } catch { /* Старые данные не мешают чтению IndexedDB. */ }
    }
  } catch { warn() }
}

export async function restoreAppearance() {
  try {
    database = await new Promise<IDBDatabase>((resolve,reject) => {
      const request = indexedDB.open('turn-the-drum-media',1)
      request.onupgradeneeded = () => request.result.createObjectStore('appearance')
      request.onsuccess = () => resolve(request.result)
      request.onerror = request.onblocked = () => reject()
    })
    const store = database.transaction('appearance').objectStore('appearance')
    function read<T>(name: string) {
      return new Promise<T | undefined>((resolve,reject) => {
        const request = store.get(name)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject()
      })
    }
    const [saved, backgrounds = [], centers = []] = await Promise.all([
      read<Omit<Appearance,'photo'|'image'> & {photo:number; image:number}>('theme'),
      read<string[]>('backgrounds'), read<string[]>('centers'),
    ])
    if (saved) {
      for (const list of [backgrounds,centers]) {
        if (!Array.isArray(list) || list.length > 5 || !list.every(validImage)) throw new Error()
      }
      const theme = parseAppearance(JSON.stringify({ ...saved,
        photo:backgrounds[saved.photo] ?? '', image:centers[saved.image] ?? '',
      }))
      useAppearance.setState({ theme, backgrounds, centers })
      return
    }
  } catch {
    database = undefined
    useAppearance.setState({warning:'Не удалось открыть хранилище оформления.'})
  }
  try {
    const legacy = localStorage.getItem(key)
    if (legacy) {
      const theme = parseAppearance(legacy)
      useAppearance.setState({ theme, backgrounds:theme.photo ? [theme.photo] : [], centers:theme.image ? [theme.image] : [] })
      save(useAppearance.getState())
    }
  } catch { useAppearance.setState({warning:'Не удалось прочитать прежнее оформление.'}) }
}

export const useAppearance = create<Saved & {
  warning: string
  change: (patch: Partial<Appearance>) => void
  remove: (center: boolean, src: string) => void
}>((set, get) => ({
  theme: defaults, backgrounds:[], centers:[], warning: '',
  change(patch) {
    const prev = get()
    const theme = { ...prev.theme, ...patch }
    const include = (list: string[], src: string) => {
      if (!src || list.includes(src)) return list
      if (list.length >= 5) throw new Error('В галерее уже пять изображений. Удалите одно, чтобы добавить новое.')
      return [...list,src]
    }
    const backgrounds = include(prev.backgrounds, theme.photo)
    const centers = include(prev.centers, theme.image)
    set({ theme, backgrounds, centers, warning:'' })
    save(get(),prev)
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
    set({ theme, [group]:prev[group].filter(item => item !== src), warning:'' })
    save(get(),prev)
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

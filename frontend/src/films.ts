import { create } from 'zustand'
import { activatePreset } from './presets'
import { newId } from './id'
import { storage, MigrationError, type FilmList } from './storage'

export type Film = { id: string; title: string; color: string; weight: number; enabled: boolean }
export const palette = ['#477de4','#8561d5','#cf5381','#e67443','#209b87','#349abe','#e8ac36','#829c47']
const clean = (title: string) => title.trim().replace(/\s+/gu, ' ')
export const searchKey = (title: string) => clean(title).normalize().toLocaleLowerCase('ru')

export function parseTitles(text: string, films: Film[]) {
  const seen = new Set(films.map(film => searchKey(film.title)))
  const titles: string[] = []
  let duplicates = 0
  for (const line of text.split(/\r\n?|\n/)) {
    const title = clean(line)
    if (!title) continue
    const key = searchKey(title)
    if (seen.has(key)) duplicates++
    else {
      titles.push(title)
      seen.add(key)
    }
  }
  return { titles, duplicates }
}

export function distribution(films: Film[], weighted: boolean, elimination = false) {
  const active = films.filter(f => f.enabled)
  // Масштабируем веса до суммирования, чтобы не переполнить Number.
  const max = weighted ? active.reduce((m, f) => Math.max(m, f.weight), 0) : 1
  const share = (film: Film) => weighted ? film.weight / max : 1
  const total = active.reduce((sum, film) => sum + share(film), 0)
  // Для доминирующего участника 1 - p может округлиться до нуля.
  const dominant = elimination && total < 2 ? active.find(f => share(f) === 1) : undefined
  const others = dominant ? active.reduce((sum, f) => f === dominant ? sum : sum + share(f), 0) : 0
  // Removing j with probability (1-p_j)/(n-1) leaves each survivor i with
  // conditional win chance p_i/(1-p_j). Summing over j != i gives p_i.
  const probability = (film: Film) => {
    if (!film.enabled || !total) return 0
    const p = share(film) / total
    if (!elimination || active.length < 2) return p
    return (film === dominant ? others / total : 1 - p) / (active.length - 1)
  }
  return {
    active,
    probability,
    chance(film: Film) {
      if (!film.enabled || !total) return '0%'
      const percent = 100 * probability(film)
      if (percent < 0.01) return '<0,01%'
      if (active.length > 1 && percent > 99.99) return '>99,99%'
      return percent.toLocaleString('ru', { maximumFractionDigits: 2 }) + '%'
    },
  }
}

type State = { films: Film[]; weighted: boolean }
let active: FilmList | undefined
export type ListAction = 'create' | 'copy' | 'rename' | 'delete' | 'select' | 'preset'
export const undoMs = 8000
let undoTimer: number | undefined

function dismiss() {
  window.clearTimeout(undoTimer)
  useFilms.setState({ deleted:undefined })
}

async function loadCatalog(initial = false) {
  const list = await storage.getList()
  const lists = await storage.getLists()
  if (active?.id !== list.id) dismiss()
  if (!initial && (active?.id !== list.id || active?.preset !== list.preset)) {
    useFilms.setState({presetWarning:await activatePreset(list.preset)})
  }
  active = list
  useFilms.setState({ lists, listId:list.id, films:list.films, weighted:list.weighted, warning:'' })
}

function makeFilms(titles:string[], films:Film[]) {
  const used = new Set(films.map(f => f.color))
  return titles.map((title, index) => {
    const color = palette.find(c => !used.has(c)) ?? palette[(films.length + index) % palette.length]
    used.add(color)
    return { title, color, weight: 1, enabled: true, id: newId() }
  })
}

export async function changeList(action: ListAction, value = '', initialTitles:string[] = []) {
  const current = active
  if (!current || useFilms.getState().busy) return
  useFilms.setState({ busy:true })
  try {
    const now = new Date().toISOString()
    if (action === 'select') await storage.selectList(value)
    else if (action === 'delete') await storage.deleteList(current.id)
    else if (action === 'preset') await storage.saveList({...current,preset:value || undefined,updatedAt:now},true)
    else if (action === 'rename') await storage.saveList({...current,name:clean(value),updatedAt:now},true)
    else {
      const copy = action === 'copy'
      await storage.saveList({
        id:newId(), name:clean(value), createdAt:now, updatedAt:now,
        gameSettings:copy ? current.gameSettings : undefined,
        preset:copy ? current.preset : undefined,
        weighted:copy && current.weighted,
        films:copy ? current.films.map(f => ({...f,id:newId()})) : makeFilms(initialTitles, []),
      },true)
    }
    await loadCatalog()
  } catch {
    useFilms.setState({ warning:'Не удалось обновить списки. Проверьте хранилище и перезагрузите страницу.' })
  } finally {
    useFilms.setState({ busy:false })
  }
}

export async function unlinkPreset(name:string) {
  if (!active || useFilms.getState().warning) throw new Error('Сначала перезагрузите списки.')
  await storage.unlinkPreset(name)
  await loadCatalog()
}

export async function restoreFilms() {
  try {
    await loadCatalog(true)
  } catch (error) {
    active = undefined
    const list = error instanceof MigrationError ? error.list : undefined
    useFilms.setState({
      films:list?.films ?? [], weighted:list?.weighted ?? false,
      warning:(list ? 'Не удалось перенести список.' : 'Не удалось прочитать список.') +
        ' Автосохранение отключено до перезагрузки страницы.',
    })
  }
}

export function saveGameSettings(gameSettings:FilmList['gameSettings']) {
  if (active) updateListSettings(active.id,{gameSettings})
}

export function updateListSettings(id:string, patch:Pick<FilmList,'gameSettings'|'preset'>) {
  const list = useFilms.getState().lists.find(item=>item.id === id)
  if (!list || !active) return
  if (id === active.id && 'preset' in patch) {
    void changeList('preset',patch.preset)
    return
  }
  persistList({...list,...patch})
}

function persistList(value:FilmList) {
  const list = {...value,updatedAt:new Date().toISOString()}
  if (active?.id === list.id) active = list
  useFilms.setState(s => ({ lists:s.lists.map(item => item.id === list.id ? list : item) }))
  void storage.saveList(list).then(() => {
    if (active === list) useFilms.setState({ warning:'' })
  }).catch(() => {
    if (useFilms.getState().lists.includes(list))
      useFilms.setState({ warning:'Изменения списка «'+list.name+'» остались только в этой вкладке.' })
  })
}

function save(films: Film[], weighted: boolean) {
  if (active) persistList({...active,films,weighted})
  return { films, weighted }
}

export const useFilms = create<State & {
  presetWarning?: string
  lists: FilmList[]
  listId: string
  busy: boolean
  deleted?: { film:Film; index:number; expires:number }
  dismiss: () => void
  undo: () => void
  setWeighted: (weighted: boolean) => void
  update: (film: Film) => void
  warning: string
  add: (text: string) => number
  remove: (id: string) => void
}>((set, get) => ({
  films:[], weighted:false, warning:'', lists:[], listId:'', busy:false, dismiss,
  add(text) {
    const films = get().films
    const { titles } = parseTitles(text, films)
    if (!titles.length) return 0
    const added = makeFilms(titles, films)
    set(save([...films, ...added], get().weighted))
    return added.length
  },
  setWeighted: weighted => set(save(get().films, weighted)),
  update: film => set(save(get().films.map(f => f.id === film.id
    ? { ...film, title: clean(film.title) } : f), get().weighted)),
  remove(id) {
    const { films, weighted } = get()
    const index = films.findIndex(f => f.id === id)
    if (index < 0) return
    window.clearTimeout(undoTimer)
    undoTimer = window.setTimeout(dismiss, undoMs)
    set({ ...save(films.filter(f => f.id !== id), weighted),
      deleted:{ film:films[index], index, expires:Date.now()+undoMs } })
  },
  undo() {
    const { deleted, films, weighted, busy } = get()
    if (!deleted || busy) return
    if (Date.now() >= deleted.expires) return dismiss()
    if (films.some(f => searchKey(f.title) === searchKey(deleted.film.title))) return
    const restored = films.slice()
    restored.splice(deleted.index,0,deleted.film)
    dismiss()
    set(save(restored,weighted))
  },
}))

import { create } from 'zustand'
import { activatePreset } from './presets'
import { newId } from './id'
import { storage, MigrationError, type FilmList } from './storage'
import { clean, palette, parseTitles, searchKey, type Film } from './filmModel'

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

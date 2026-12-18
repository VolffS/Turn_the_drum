import { create } from 'zustand'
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
  // Removing j with probability (1-p_j)/(n-1) leaves each survivor i with
  // conditional win chance p_i/(1-p_j). Summing over j != i gives p_i.
  const probability = (film: Film) => {
    if (!film.enabled || !total) return 0
    const p = share(film) / total
    return elimination && active.length > 1 ? (1-p)/(active.length-1) : p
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

export async function restoreFilms() {
  try {
    active = await storage.getList()
    useFilms.setState({ films:active.films, weighted:active.weighted })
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

function save(films: Film[], weighted: boolean) {
  if (active) {
    const list = { ...active, films, weighted, updatedAt:new Date().toISOString() }
    active = list
    void storage.saveList(list).then(() => {
      if (active === list) useFilms.setState({ warning:'' })
    }).catch(() => {
      if (active === list) useFilms.setState({ warning:'Список изменён только в этой вкладке.' })
    })
  }
  return { films, weighted }
}

export const useFilms = create<State & {
  setWeighted: (weighted: boolean) => void
  update: (film: Film) => void
  warning: string
  add: (text: string) => number
  remove: (id: string) => void
}>((set, get) => ({
  films:[], weighted:false, warning:'',
  add(text) {
    const films = get().films
    const { titles } = parseTitles(text, films)
    if (!titles.length) return 0
    const used = new Set(films.map(f => f.color))
    const added = titles.map((title, index) => {
      const color = palette.find(c => !used.has(c)) ?? palette[(films.length + index) % palette.length]
      used.add(color)
      return { title, color, weight: 1, enabled: true, id: newId() }
    })
    set(save([...films, ...added], get().weighted))
    return added.length
  },
  setWeighted: weighted => set(save(get().films, weighted)),
  update: film => set(save(get().films.map(f => f.id === film.id
    ? { ...film, title: clean(film.title) } : f), get().weighted)),
  remove: id => set(save(get().films.filter(f => f.id !== id), get().weighted)),
}))

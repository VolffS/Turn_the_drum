import { create } from 'zustand'

export type Film = { id: string; title: string; color: string; weight: number; enabled: boolean }
const storageKey = 'turn-the-drum.films.v1'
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

export function distribution(films: Film[], weighted: boolean) {
  const active = films.filter(f => f.enabled)
  // Масштабируем веса до суммирования, чтобы не переполнить Number.
  const max = weighted ? active.reduce((m, f) => Math.max(m, f.weight), 0) : 1
  const share = (film: Film) => weighted ? film.weight / max : 1
  const total = active.reduce((sum, film) => sum + share(film), 0)
  const probability = (film: Film) => film.enabled && total ? share(film) / total : 0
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
function load(): State & { warning: string } {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    // В версии 0.2 сохранялся только массив фильмов.
    const { films, weighted } = Array.isArray(data) ? { films: data, weighted: false } : data
    const ids = new Set<string>()
    if (typeof weighted !== 'boolean' || !Array.isArray(films) || !films.every(f => {
      if (!f || typeof f.id !== 'string' || !f.id || ids.has(f.id) ||
        typeof f.title !== 'string' || !clean(f.title) || !Number.isFinite(f.weight) || f.weight <= 0 ||
        (f.enabled !== undefined && typeof f.enabled !== 'boolean') ||
        typeof f.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(f.color)) return false
      ids.add(f.id)
      return true
    })) throw new Error('Invalid film list')
    return { films: films.map(f => ({ ...f, enabled: f.enabled ?? true })), weighted, warning: '' }
  } catch {
    return { films: [], weighted: false, warning: 'Не удалось прочитать список. Автосохранение отключено до перезагрузки страницы.' }
  }
}

const initial = load()
function save(films: Film[], weighted: boolean) {
  if (initial.warning) return { films, weighted, warning: initial.warning }
  try {
    localStorage.setItem(storageKey, JSON.stringify({films, weighted}))
    return { films, weighted, warning: '' }
  } catch {
    return { films, weighted, warning: 'Не удалось сохранить изменения. Они доступны только в этой вкладке до перезагрузки.' }
  }
}

export const useFilms = create<State & {
  setWeighted: (weighted: boolean) => void
  update: (film: Film) => void
  warning: string
  add: (text: string) => number
  remove: (id: string) => void
}>((set, get) => ({
  ...initial,
  add(text) {
    const films = get().films
    const { titles } = parseTitles(text, films)
    if (!titles.length) return 0
    const used = new Set(films.map(f => f.color))
    const added = titles.map((title, index) => {
      const color = palette.find(c => !used.has(c)) ?? palette[(films.length + index) % palette.length]
      used.add(color)
      return { title, color, weight: 1, enabled: true, id: crypto.randomUUID() }
    })
    set(save([...films, ...added], get().weighted))
    return added.length
  },
  setWeighted: weighted => set(save(get().films, weighted)),
  update: film => set(save(get().films.map(f => f.id === film.id
    ? { ...film, title: clean(film.title) } : f), get().weighted)),
  remove: id => set(save(get().films.filter(f => f.id !== id), get().weighted)),
}))

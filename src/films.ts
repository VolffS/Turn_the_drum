import { create } from 'zustand'

type Film = { id: string; title: string; color: string; weight: number }
const storageKey = 'turn-the-drum.films.v1'
const palette = ['#477de4','#8561d5','#cf5381','#e67443','#209b87','#349abe','#e8ac36','#829c47']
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

function load(): { films: Film[]; warning: string } {
  try {
    const films = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    const ids = new Set<string>()
    if (!Array.isArray(films) || !films.every(f => {
      if (!f || typeof f.id !== 'string' || !f.id || ids.has(f.id) ||
        typeof f.title !== 'string' || !clean(f.title) || f.weight !== 1 ||
        typeof f.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(f.color)) return false
      ids.add(f.id)
      return true
    })) throw new Error('Invalid film list')
    return { films, warning: '' }
  } catch {
    return { films: [], warning: 'Не удалось прочитать список. Автосохранение отключено до перезагрузки страницы.' }
  }
}

const initial = load()
function save(films: Film[]) {
  if (initial.warning) return { films, warning: initial.warning }
  try {
    localStorage.setItem(storageKey, JSON.stringify(films))
    return { films, warning: '' }
  } catch {
    return { films, warning: 'Не удалось сохранить изменения. Они доступны только в этой вкладке до перезагрузки.' }
  }
}

export const useFilms = create<{
  films: Film[]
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
      return { title, color, weight: 1, id: crypto.randomUUID() }
    })
    set(save([...films, ...added]))
    return added.length
  },
  remove: id => set(save(get().films.filter(f => f.id !== id))),
}))

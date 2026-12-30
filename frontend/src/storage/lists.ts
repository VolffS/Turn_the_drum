import { validOptions } from '../gameSettings'
import type { FilmList } from './types'
import type { Film } from '../filmModel'
import { newId } from '../id'

const key = 'turn-the-drum.lists.v1'
const legacyKey = 'turn-the-drum.films.v1'
export type Catalog = { schemaVersion: 1; activeListId: string; lists: FilmList[] }

export function checkFilms({ films, weighted }: Pick<FilmList, 'films' | 'weighted'>) {
  const ids = new Set<string>()
  if (typeof weighted !== 'boolean' || !Array.isArray(films) || !films.every(f => {
    if (!f || typeof f.id !== 'string' || !f.id || ids.has(f.id) ||
        typeof f.title !== 'string' || !f.title.trim() || !Number.isFinite(f.weight) || f.weight <= 0 ||
        typeof f.enabled !== 'boolean' || typeof f.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(f.color)) return false
    ids.add(f.id)
    return true
  })) throw new Error('Повреждены данные участников')
}

export function checkCatalog(data: Catalog) {
  if (data.schemaVersion !== 1 || !Array.isArray(data.lists)) throw new Error('Неизвестный формат списков')
  const ids = new Set<string>()
  for (const list of data.lists) {
    if (typeof list.id !== 'string' || !list.id || ids.has(list.id) ||
        typeof list.name !== 'string' || !list.name.trim() ||
        !Number.isFinite(Date.parse(list.createdAt)) || !Number.isFinite(Date.parse(list.updatedAt)))
      throw new Error('Повреждён список')
    if (list.preset !== undefined && (typeof list.preset !== 'string' || !list.preset.trim() || list.preset.length > 60))
      throw new Error('Некорректная привязка пресета')
    if (list.gameSettings !== undefined && !validOptions(list.gameSettings)) throw new Error('Некорректные настройки игры')
    checkFilms(list)
    ids.add(list.id)
  }
  if (!ids.has(data.activeListId)) throw new Error('Не найден активный список')
  return data
}

function write(data: Catalog) {
  localStorage.setItem(key, JSON.stringify(checkCatalog(data)))
}

function read(): Catalog {
  const raw = localStorage.getItem(key)
  if (raw !== null) return checkCatalog(JSON.parse(raw))
  const legacy = localStorage.getItem(legacyKey)
  const old = JSON.parse(legacy ?? '[]')
  const { films, weighted } = Array.isArray(old) ? { films: old, weighted: false } : old
  const now = new Date().toISOString()
  const list: FilmList = {
    id: newId(), name: 'Основной список', createdAt: now, updatedAt: now, weighted,
    films: films.map((f: Film) => ({ ...f, enabled: f.enabled === undefined ? true : f.enabled })),
  }
  checkFilms(list)
  const catalog: Catalog = { schemaVersion: 1, activeListId: list.id, lists: [list] }
  try {
    write(catalog)
    if (localStorage.getItem(key) !== JSON.stringify(catalog)) throw new Error()
  } catch {
    // Даже при переполнении квоты открываем старый список в памяти.
    throw new MigrationError(list)
  }
  if (legacy !== null) {
    try { localStorage.removeItem(legacyKey) } catch { /* Новая запись уже проверена. */ }
  }
  return catalog
}

export class MigrationError extends Error {
  constructor(readonly list: FilmList) { super('Не удалось сохранить новый формат') }
}

export function withoutPreset(data: Catalog, name: string): Catalog {
  const updatedAt = new Date().toISOString()
  return {...data, lists:data.lists.map(list => list.preset === name
    ? {...list, preset:undefined, updatedAt} : list)}
}

export const lists = {
  async unlinkPreset(name:string) { write(withoutPreset(read(),name)) },
  async getLists() { return read().lists },
  async getList(id?: string) {
    const data = read()
    const list = data.lists.find(item => item.id === (id ?? data.activeListId))
    if (!list) throw new Error('Нет такого списка')
    return list
  },
  async saveList(list: FilmList, select = false) {
    const data = read()
    if (select) data.activeListId = list.id
    const index = data.lists.findIndex(item => item.id === list.id)
    if (index < 0) data.lists.push(list)
    else data.lists[index] = list
    write(data)
  },
  async selectList(id: string) {
    write({ ...read(), activeListId: id })
  },
  async deleteList(id: string) {
    const data = read()
    data.lists = data.lists.filter(item => item.id !== id)
    if (!data.lists.length) throw new Error('Нельзя удалить единственный список')
    if (data.activeListId === id) data.activeListId = data.lists[0].id
    write(data)
  },
}

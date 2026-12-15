import type { Film } from '../films'
import type { Settings } from '../spinSettings'
import type { Levels } from '../wheelAudio'
import type { Saved } from '../appearanceFormat'
import type { Channel, Libraries, Library } from '../audioLibrary'

export type StorageContext = {
  mode: 'browser' | 'server' | 'external'
  scopeId?: string
}
export type DevicePreferences = {
  mode: StorageContext['mode']
  localOverrides: Array<'appearance' | 'sound' | 'spin'>
}
export type FilmList = {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  weighted: boolean
  films: Film[]
}
export type Preferences = { spin: Settings; sound: Levels }

export interface StorageAdapter {
  readonly context: StorageContext
  getLists(): Promise<FilmList[]>
  getList(id?: string): Promise<FilmList>
  saveList(list: FilmList): Promise<void>
  selectList(id: string): Promise<void>
  deleteList(id: string): Promise<void>
  getSettings<K extends keyof Preferences>(group: K): Promise<Preferences[K] | undefined>
  saveSettings<K extends keyof Preferences>(group: K, value: Preferences[K]): Promise<void>
  getAppearance(): Promise<Saved | undefined>
  saveAppearance(value: Saved): Promise<void>
  getTracks(): Promise<Libraries>
  saveTracks(channel: Channel, value: Library): Promise<void>
}

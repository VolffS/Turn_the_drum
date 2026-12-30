import type { Film } from '../filmModel'
import type { Settings, Overrides } from '../gameSettings'
import type { Levels } from '../soundFormat'
import type { Saved } from '../appearanceFormat'
import type { AudioLibrary } from '../audioFiles'

export type StorageContext = {
  mode: 'browser' | 'server' | 'external'
  scopeId?: string
}
export type DevicePreferences = {
  textSize?: 100 | 115 | 130
  highContrast?: boolean
  mode: StorageContext['mode']
  wheelControls?: { center:boolean; volume:boolean }
  localOverrides: Array<'appearance' | 'sound' | 'spin'>
}
export type FilmList = {
  preset?: string
  gameSettings?: Overrides
  id: string
  name: string
  createdAt: string
  updatedAt: string
  weighted: boolean
  films: Film[]
}
export type Preferences = { presets: { items: import('../presetFormat').Preset[] }; spin: Settings; sound: Levels }

export interface StorageAdapter {
  getHistory(): Promise<import('../results').HistoryRecord[]>
  removeHistory(ids:string[]): Promise<void>
  getDrafts(): Promise<import('../history').Game[]>
  changeGame(change: import('../history').Change): Promise<void>
  readonly context: StorageContext
  getLists(): Promise<FilmList[]>
  getList(id?: string): Promise<FilmList>
  saveList(list: FilmList, select?: boolean): Promise<void>
  selectList(id: string): Promise<void>
  unlinkPreset(name: string): Promise<void>
  deleteList(id: string): Promise<void>
  getSettings<K extends keyof Preferences>(group: K, options?: { readonly: boolean }): Promise<Preferences[K] | undefined>
  saveSettings<K extends keyof Preferences>(group: K, value: Preferences[K]): Promise<void>
  getAppearance(): Promise<Saved | undefined>
  saveAppearance(value: Saved): Promise<void>
  getTracks(): Promise<AudioLibrary>
  saveTracks(value: AudioLibrary): Promise<void>
}

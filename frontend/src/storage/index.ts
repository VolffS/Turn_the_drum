import type { DevicePreferences, Preferences, StorageAdapter } from './types'
import { lists } from './lists'
import { getDrafts, changeGame, getHistory, removeHistory } from './history'
import { getAppearance, saveAppearance, getTracks, saveTracks } from './media'
import { server } from './server'

export type { FilmList, StorageContext, StorageAdapter } from './types'
export { MigrationError } from './lists'

// Выбор устройства всегда остаётся в этом браузере, независимо от поставщика данных.
const deviceKey = 'turn-the-drum.device.v1'
export function saveDevicePreferences(value: DevicePreferences) {
  localStorage.setItem(deviceKey, JSON.stringify(value))
}
export function getDevicePreferences(): DevicePreferences {
  const fallback: DevicePreferences = { mode:'browser', localOverrides:[] }
  try {
    const raw = localStorage.getItem(deviceKey)
    if (raw === null) {
      saveDevicePreferences(fallback)
      return fallback
    }
    const value = JSON.parse(raw)
    if (['browser','server','external'].includes(value.mode) && Array.isArray(value.localOverrides) &&
        value.localOverrides.every((key: string) => ['appearance','spin','sound'].includes(key))) return value
  } catch { /* Выбор недоступен. Продолжаем локально. */ }
  return fallback
}

const browser: StorageAdapter = {
  context: { mode:'browser' },
  ...lists,
  getDrafts, changeGame, getHistory, removeHistory,
  getAppearance, saveAppearance, getTracks, saveTracks,
  async getSettings<K extends keyof Preferences>(group: K) {
    const raw = localStorage.getItem('turn-the-drum.' + group + '.v1')
    return raw === null ? undefined : JSON.parse(raw)
  },
  async saveSettings(group, value) {
    localStorage.setItem('turn-the-drum.' + group + '.v1', JSON.stringify(value))
  },
}

// Адаптер не меняется внутри вкладки до полной перезагрузки состояния.
export const storage = getDevicePreferences().mode === 'server' ? server : browser
export function switchMode(mode: 'browser' | 'server') {
  saveDevicePreferences({ ...getDevicePreferences(), mode })
  location.reload()
}

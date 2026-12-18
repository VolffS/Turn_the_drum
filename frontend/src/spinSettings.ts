import { useState } from 'react'
import { storage } from './storage'
const defaults = { random: false, fixed: '15', min: '10', max: '30', split: 0 }
export type Settings = typeof defaults

function validSeconds(value: string) {
  return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 120
}

function validate(s: Settings) {
  const fields = s.random ? [s.min, s.max] : [s.fixed]
  if (!fields.every(validSeconds)) return 'Введите целое число от 1 до 120 секунд.'
  if (s.random && Number(s.min) > Number(s.max)) return 'Минимум не может быть больше максимума.'
  return ''
}

let savedSettings = defaults
let readError = ''

export async function restoreSpinSettings() {
  try {
    const saved = await storage.getSettings('spin')
    if (saved === undefined) return
    if (typeof saved.random !== 'boolean' || !Number.isInteger(saved.split) || saved.split < 0 || saved.split > 9 ||
        ![saved.fixed, saved.min, saved.max].every(v => typeof v === 'string' && validSeconds(v)) ||
        Number(saved.min) > Number(saved.max)) throw new Error()
    savedSettings = saved
  } catch { readError = 'Не удалось прочитать настройки колеса. Сохранение отключено.' }
}

export function currentSpin() { return savedSettings }
export async function applySpin(value: Settings) {
  if (readError) throw new Error(readError)
  await storage.saveSettings('spin', value)
  savedSettings = value
}

export function useSpinSettings() {
  const [settings, setSettings] = useState(savedSettings)
  const [warning, setWarning] = useState(readError)
  function change(patch: Partial<Settings>) {
    const next = { ...settings, ...patch }
    if (patch.random !== undefined && validate(settings)) {
      if (settings.random) Object.assign(next, { min: defaults.min, max: defaults.max })
      else next.fixed = defaults.fixed
    }
    setSettings(next)
    if (validate(next)) return
    savedSettings = next
    if (readError) return
    void storage.saveSettings('spin', next)
      .then(() => setWarning(''))
      .catch(() => setWarning('Не удалось сохранить настройки колеса.'))
  }
  return { settings, change, error: validate(settings), warning }
}

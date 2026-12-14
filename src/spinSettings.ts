import { useState } from 'react'

const key = 'turn-the-drum.spin.v1'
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

function load(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (saved && typeof saved.random === 'boolean' &&
        Number.isInteger(saved.split) && saved.split >= 0 && saved.split <= 9 &&
        [saved.fixed, saved.min, saved.max].every(v => typeof v === 'string' && validSeconds(v)) &&
        Number(saved.min) <= Number(saved.max)) return saved
  } catch { /* При недоступном хранилище можно работать в памяти. */ }
  return defaults
}

export function useSpinSettings() {
  const [settings, setSettings] = useState(load)
  const [warning, setWarning] = useState('')
  function change(patch: Partial<Settings>) {
    const next = { ...settings, ...patch }
    if (patch.random !== undefined && validate(settings)) {
      if (settings.random) Object.assign(next, { min: defaults.min, max: defaults.max })
      else next.fixed = defaults.fixed
    }
    setSettings(next)
    if (validate(next)) return
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setWarning('')
    } catch {
      setWarning('Не удалось сохранить настройки колеса.')
    }
  }
  return { settings, change, error: validate(settings), warning }
}

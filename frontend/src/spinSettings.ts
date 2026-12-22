import { useState } from 'react'
import { storage } from './storage'
import { saveGameSettings, useFilms } from './films'
import { defaults, timingKeys, validOptions, validSeconds, type Overrides, type Settings, type Source } from './gameSettings'

function validate(s: Settings) {
  const fields = s.random ? [s.min, s.max] : [s.fixed]
  if (!fields.every(validSeconds)) return 'Введите целое число от 1 до 120 секунд.'
  if (s.random && Number(s.min) > Number(s.max)) return 'Минимум не может быть больше максимума.'
  return ''
}

let globalSettings = defaults
let readError = ''

export async function restoreSpinSettings() {
  try {
    const saved = await storage.getSettings('spin')
    if (saved === undefined) return
    if (!validOptions(saved,true)) throw new Error()
    globalSettings = {...defaults,...saved}
  } catch { readError = 'Не удалось прочитать настройки колеса. Сохранение отключено.' }
}

export function timing({random,fixed,min,max}:Settings) {
  return {random,fixed,min,max}
}

export function currentGlobals() { return globalSettings }

export function useSpinSettings() {
  const overrides = useFilms(s=>s.lists.find(list=>list.id === s.listId)?.gameSettings) ?? {}
  const [current,setCurrent] = useState<Settings>(()=>({...globalSettings,...overrides}))
  const [temporary,setTemporary] = useState<Settings>()
  const settings = temporary ?? current
  function resume(listId:string) {
    const state = useFilms.getState()
    if (listId !== state.listId) {
      const source = state.lists.find(item=>item.id === listId)
      setTemporary({...globalSettings,...source?.gameSettings})
    }
  }
  function newGame(mode:Settings['mode']) {
    setTemporary(undefined)
    if (mode !== current.mode) change({mode},true)
  }
  const [warning,setWarning] = useState(readError)

  function change(patch: Overrides, preparing = false) {
    const next = {...(preparing ? current : settings),...patch}
    const isTime = timingKeys.some(key=>patch[key] !== undefined)
    if (patch.random !== undefined && validate(settings)) {
      if (settings.random) Object.assign(next,{min:defaults.min,max:defaults.max})
      else next.fixed = defaults.fixed
    }
    if (temporary && !preparing) {
      setTemporary(next)
      return
    }
    setCurrent(next)
    // Invalid time input stays in the field and never leaks into another setting.
    if (isTime && validate(next)) return
    const key = isTime ? 'fixed' : Object.keys(patch)[0] as Source
    const values = isTime ? timing(next) : patch
    if (overrides[key] !== undefined) {
      saveGameSettings({...overrides,...values})
      return
    }
    globalSettings = {...globalSettings,...values}
    if (readError) return
    void storage.saveSettings('spin',globalSettings)
      .then(()=>setWarning(''))
      .catch(()=>setWarning('Не удалось сохранить настройки колеса.'))
  }
  return {settings,temporary:!!temporary,resume,newGame,preferredMode:current.mode,change,error:validate(settings),warning}
}

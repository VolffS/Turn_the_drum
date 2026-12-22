import type { Mode } from './history'

export const defaults = {
  random:false, fixed:'15', min:'10', max:'30', split:0,
  mode:'normal' as Mode, automatic:false, pause:3,
}
export type Settings = typeof defaults
export type Overrides = Partial<Settings>
export const sources = {
  mode:'Игровой режим', fixed:'Длительность', split:'Разделение секторов',
  automatic:'Автораунды', pause:'Пауза между раундами',
}
export type Source = keyof typeof sources
export const timingKeys = ['fixed','min','max','random'] as const

export function validSeconds(value:string) {
  return typeof value === 'string' && /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 120
}

export function validOptions(value:Overrides, global = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const {fixed,min,max,random,split,mode,automatic,pause} = value
  if (global || timingKeys.some(key=>value[key] !== undefined)) {
    if (typeof random !== 'boolean' || ![fixed,min,max].every(v=>v !== undefined && validSeconds(v)) ||
        Number(min) > Number(max)) return false
  }
  return ((split === undefined && !global) || (typeof split === 'number' && Number.isInteger(split) && split >= 0 && split <= 9)) &&
    (mode === undefined || ['normal','elimination','tournament'].includes(mode)) &&
    (automatic === undefined || typeof automatic === 'boolean') &&
    (pause === undefined || (Number.isInteger(pause) && pause >= 1 && pause <= 30))
}

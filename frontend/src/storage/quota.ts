import { create } from 'zustand'
import type { AudioLibrary } from '../audioFiles'
import type { Saved } from '../appearanceFormat'

export const MB = 1024 ** 2
export const browserLimit = 250 * MB
export const useQuota = create(() => ({ limit:browserLimit, images:0, audio:0, ready:false }))

// Считаем байты изображения после обработки без накладных расходов строки Base64.
export function imageBytes(src:string) {
  const padding = src.endsWith('==') ? 2 : src.endsWith('=') ? 1 : 0
  return Math.floor((src.length - src.indexOf(',') - 1) * 3 / 4) - padding
}

export function galleryBytes(value:Pick<Saved,'backgrounds'|'centers'>) {
  return [...value.backgrounds,...value.centers].reduce((sum,src) => sum + imageBytes(src),0)
}

export function audioBytes(value:AudioLibrary) {
  return value.files.reduce((sum,file)=>sum+file.size,0)
}

export function formatMB(bytes:number) {
  return (bytes / MB).toLocaleString('ru',{ maximumFractionDigits:2 }) + ' МБ'
}

export class MediaLimitError extends Error {}

export function checkAddition(bytes:number) {
  if (bytes <= 0) return
  const {limit,images,audio,ready} = useQuota.getState()
  if (!ready) throw new MediaLimitError('Дождитесь загрузки медиатеки.')
  const free = Math.max(0,limit-images-audio)
  if (bytes > free) throw new MediaLimitError(
    'Недостаточно места в медиатеке. Нужно ' + formatMB(bytes) + ', свободно ' + formatMB(free) + '.')
}

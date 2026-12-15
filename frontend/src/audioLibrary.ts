import { storage } from './storage'
import { create } from 'zustand'

export type Channel = 'music' | 'mechanics' | 'victory'
export type Library = { files: File[]; selected: number }
export type Libraries = Record<Channel, Library>

const empty = (): Library => ({ files: [], selected: -1 })
export const useTrack = create(() => ({
  music: empty(), mechanics: empty(), victory: empty(),
  warning: '', busy: true, preview: '',
}))

export async function restoreTracks() {
  try { useTrack.setState(await storage.getTracks()) }
  catch { useTrack.setState({ warning:'Не удалось загрузить сохранённые звуки.' }) }
  finally { useTrack.setState({ busy:false }) }
}

async function commit(channel: Channel, library: Library) {
  useTrack.setState({ [channel]:library, warning:'', busy:true })
  try { await storage.saveTracks(channel,library) }
  catch { useTrack.setState({warning:'Изменение звука сохранено только в этой вкладке.'}) }
  finally { useTrack.setState({busy:false}) }
}

async function validate(file: File) {
  if (!/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name) || !file.size || file.size > 50 * 1024 ** 2)
    throw new Error('Выберите поддерживаемый аудиофайл до 50 МБ.')
  const probe = new Audio()
  const url = URL.createObjectURL(file)
  try {
    await new Promise<void>((resolve,reject) => {
      probe.oncanplay = () => resolve()
      probe.onerror = () => reject(new Error('Не удалось воспроизвести «' + file.name + '».'))
      probe.preload = 'auto'
      probe.src = url
    })
  } finally {
    probe.removeAttribute('src')
    probe.load()
    URL.revokeObjectURL(url)
  }
}

export async function addTracks(channel: Channel, additions: File[]) {
  const state = useTrack.getState()
  if (state.busy || !additions.length) return
  const files = state[channel].files
  useTrack.setState({busy:true,warning:''})
  try {
    if (files.length + additions.length > 5)
      throw new Error('Свободных мест в этом списке: ' + (5-files.length) + ' из 5.')
    for (const file of additions) await validate(file)
    await commit(channel, { files:[...files,...additions], selected:files.length })
  } catch (e) {
    useTrack.setState({ busy:false, warning:e instanceof Error ? e.message : 'Не удалось добавить аудио.' })
  }
}

export function selectTrack(channel: Channel, selected: number) {
  const state = useTrack.getState()
  if (!state.busy) void commit(channel, { ...state[channel], selected })
}

export function removeTrack(channel: Channel, index: number) {
  const state = useTrack.getState()
  if (state.busy) return
  const { files, selected } = state[channel]
  void commit(channel, {
    files:files.filter((_,i) => i !== index),
    selected:selected === index ? -1 : selected > index ? selected - 1 : selected,
  })
}

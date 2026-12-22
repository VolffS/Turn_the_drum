import { globalStyle, globalSelection } from './globalStyle'
import { storage } from './storage'
import { checkAddition, MediaLimitError } from './storage/quota'
import { create } from 'zustand'

import { channels, emptyAudio, includeFile, type AudioLibrary, type Channel } from './audioFiles'
export type { Channel } from './audioFiles'

export const useTrack = create(() => ({
  ...emptyAudio(),
  warning: '', busy: true, preview: '',
}))

export async function restoreTracks() {
  try { useTrack.setState(await storage.getTracks()) }
  catch { useTrack.setState({ warning:'Не удалось загрузить сохранённые звуки.' }) }
  finally { useTrack.setState({ busy:false }) }
}

export async function commit(library:AudioLibrary) {
  useTrack.setState({warning:'', busy:true})
  try {
    const saved = globalStyle ? {...library,selected:globalSelection(library.files)} : library
    if (!globalStyle || library.files !== useTrack.getState().files) await storage.saveTracks(saved)
    if (globalStyle) globalStyle.tracks = saved
    useTrack.setState(library)
    return true
  } catch (error) {
    useTrack.setState({warning:error instanceof MediaLimitError ? error.message : 'Не удалось сохранить аудиотеку.'})
    return false
  } finally { useTrack.setState({busy:false}) }
}

export async function validate(file: File) {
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
  const files = [...state.files]
  useTrack.setState({busy:true,warning:''})
  try {
    let first = -1
    let bytes = 0
    for (const file of additions) {
      const length = files.length
      if (file.size > 50 * 1024 ** 2) throw new Error('Аудиофайл превышает 50 МБ.')
      const index = await includeFile(files,file)
      if (index === length) {
        bytes += file.size
        checkAddition(bytes)
        await validate(file)
      }
      if (first === -1) first = index
    }
    checkAddition(bytes)
    await commit({files,selected:{...state.selected,[channel]:first}})
  } catch (e) {
    useTrack.setState({ busy:false, warning:e instanceof Error ? e.message : 'Не удалось добавить аудио.' })
  }
}

export function selectTrack(channel: Channel, index: number) {
  const {files,selected,busy} = useTrack.getState()
  if (!busy) void commit({files,selected:{...selected,[channel]:index}})
}

export function removeTrack(index:number) {
  const state = useTrack.getState()
  if (state.busy) return
  const selected = {...state.selected}
  for (const c of channels) {
    if (selected[c]===index) selected[c]=-1
    else if (selected[c]>index) selected[c]--
  }
  void commit({files:state.files.filter((_,i)=>i!==index),selected})
}

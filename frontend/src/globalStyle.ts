import type { Appearance } from './appearanceFormat'
import type { AudioLibrary } from './audioFiles'
import type { Levels } from './soundFormat'

// While editing a linked preset, only library changes belong in global storage.
type GlobalStyle = {
  theme: Appearance
  sound: Levels
  tracks: AudioLibrary
}
export let globalStyle: GlobalStyle | undefined
export function rememberStyle(value?: GlobalStyle) {
  globalStyle = value
}

export function globalSelection(files: File[]) {
  const tracks = globalStyle!.tracks
  const index = (channel: keyof AudioLibrary['selected']) => files.indexOf(tracks.files[tracks.selected[channel]])
  return {music:index('music'), mechanics:index('mechanics'), victory:index('victory')}
}

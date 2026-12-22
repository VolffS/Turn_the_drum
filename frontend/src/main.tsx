import React from 'react'
import { createRoot } from 'react-dom/client'
import { createTheme, MantineProvider } from '@mantine/core'
import '@mantine/core/styles.css'
import '@fontsource-variable/manrope/index.css'
import App from './App'
import { restoreAppearance, useAppearance } from './appearance'
import { activatePreset, usePresets, watchPresetChanges } from './presets'
import { restoreFilms, useFilms } from './films'
import { loadDrafts, useHistoryStatus } from './history'
import { restoreSpinSettings } from './spinSettings'
import { restoreSound } from './wheelAudio'
import { restoreTracks, useTrack } from './audioLibrary'
import { useQuota, audioBytes, galleryBytes } from './storage/quota'
import { storage } from './storage'
import { checkConnection, useConnection } from './storage/server'
import { StorageError } from './StorageSettings'
import { applyAccessibility } from './AccessibilitySettings'
import './contrast.css'

const theme = createTheme({
  fontFamily: 'Manrope Variable, sans-serif',
  defaultRadius: 'md',
  primaryColor: 'blue',
})

applyAccessibility()
const root = createRoot(document.getElementById('root')!)
async function start() {
  if (storage.context.mode === 'server') {
    root.render(<p style={{color:'white',textAlign:'center'}}>Открываем общие данные…</p>)
    try { await checkConnection() } catch { return }
    const timer = window.setInterval(() => {
      void checkConnection().catch(() => window.clearInterval(timer))
    }, 15000)
  }
  window.addEventListener('beforeunload',event => {
    if (usePresets.getState().saving || useConnection.getState().pending || useHistoryStatus.getState().pending) {
      event.preventDefault()
      event.returnValue = true
    }
  })
  useAppearance.subscribe((value,previous) => {
    if (value.backgrounds !== previous.backgrounds || value.centers !== previous.centers)
      useQuota.setState({images:galleryBytes(value)})
  })
  useTrack.subscribe((value,previous) => {
    if (value.files !== previous.files)
      useQuota.setState({audio:audioBytes(value)})
  })
  watchPresetChanges()
  const tracks = restoreTracks().then(() => useQuota.setState({ready:true}))
  await Promise.all([restoreAppearance(), restoreFilms(), restoreSpinSettings(), restoreSound(), loadDrafts()])
  const {lists,listId} = useFilms.getState()
  const preset = lists.find(item => item.id === listId)?.preset
  if (preset) {
    await tracks
    useFilms.setState({presetWarning:await activatePreset(preset)})
  }
}

void start().finally(() => root.render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <App/>
    <StorageError/>
  </MantineProvider>
))

import React from 'react'
import { createRoot } from 'react-dom/client'
import { createTheme, MantineProvider } from '@mantine/core'
import '@mantine/core/styles.css'
import '@fontsource-variable/manrope/index.css'
import App from './App'
import { restoreAppearance } from './appearance'

const theme = createTheme({
  fontFamily: 'Manrope Variable, sans-serif',
  defaultRadius: 'md',
  primaryColor: 'blue',
})

restoreAppearance().then(() => createRoot(document.getElementById('root')!).render(
  <MantineProvider theme={theme} forceColorScheme="dark"><App /></MantineProvider>
))

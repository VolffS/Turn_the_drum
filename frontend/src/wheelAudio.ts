import { create } from 'zustand'
import { useTrack, type Channel } from './audioLibrary'
import { globalStyle } from './globalStyle'
import { storage } from './storage'
const defaults = { muted: false, volume: 65, music: 85, mechanics: 0, victory: 0 }
export type Levels = typeof defaults

export const useSound = create<Levels>(() => defaults)
export const useSoundWarning = create<string>(() => '')
let readable = false

export async function restoreSound() {
  try {
    const data = await storage.getSettings('sound')
    if (data !== undefined) {
      if (typeof data.muted !== 'boolean' || ![data.volume,data.music,data.mechanics,data.victory]
        .every(n => Number.isInteger(n) && n >= 0 && n <= 100)) throw new Error()
      useSound.setState(data)
    }
    readable = true
    levels()
  } catch { useSoundWarning.setState('Не удалось прочитать громкость. Сохранение отключено.') }
}

const player = new Audio()
let fade = 1
let generation = 0
const players = { music:player, victory:new Audio() }
const preview = new Audio()
let previewChannel: Channel = 'music'
let previewEnd: number | undefined
let clickBuffer: AudioBuffer | undefined
let activeClick: AudioBufferSourceNode | undefined
let loadingClick = 0
let audio: AudioContext | undefined
let buses: { mechanics: GainNode; victory: GainNode } | undefined
let lastClick = -Infinity

// Декодируем один раз при выборе файла. В памяти остаётся только сам щелчок.
async function prepareClick(file?: File) {
  const version = ++loadingClick
  clickBuffer = undefined
  if (!file) return
  try {
    const decoder = new OfflineAudioContext(1,1,48000)
    const decoded = await decoder.decodeAudioData(await file.arrayBuffer())
    if (version !== loadingClick) return
    const channels = Array.from({length:decoded.numberOfChannels}, (_,i) => decoded.getChannelData(i))
    const limit = Math.min(decoded.length, Math.ceil(decoded.sampleRate * 0.18))
    let start = 0
    while (start < limit && channels.every(c => Math.abs(c[start]) < 0.002)) start++
    start = start === limit ? 0 : Math.max(0, start - Math.ceil(decoded.sampleRate * 0.001))
    const length = Math.min(limit, decoded.length - start)
    const clip = decoder.createBuffer(channels.length,length,decoded.sampleRate)
    channels.forEach((samples,i) => {
      const output = clip.getChannelData(i)
      output.set(samples.subarray(start,start+length))
      const tail = Math.min(length,Math.ceil(decoded.sampleRate * 0.004))
      for (let j = 0; j < tail; j++) output[length-1-j] *= j / tail
    })
    clickBuffer = clip
  } catch {
    if (version === loadingClick) useTrack.setState({warning:'Не удалось подготовить щелчок. Используется стандартный звук.'})
  }
}

export function clickLeadMs() {
  if (!audio || audio.state !== 'running') return 0
  return Math.min(150, 1000 * ((audio.baseLatency || 0) + (audio.outputLatency || 0)))
}

export function levels() {
  const { muted, volume, mechanics, victory } = useSound.getState()
  const scale = muted ? 0 : volume / 10000
  player.volume = Math.min(1,scale * useSound.getState().music * fade)
  player.muted = muted
  players.victory.volume = scale * victory
  preview.volume = scale * useSound.getState()[previewChannel]
  if (!audio || !buses) return
  buses.mechanics.gain.setTargetAtTime(scale * mechanics, audio.currentTime, 0.008)
  buses.victory.gain.setTargetAtTime(scale * victory, audio.currentTime, 0.008)
}

// Инициализация из обработчика нажатия, включая быстрый запуск из меню.
export function enableAudio() {
  levels()
  if (useSound.getState().muted) return
  if (!useSound.getState().mechanics && !useSound.getState().victory) return
  try {
    if (!audio || audio.state === 'closed') {
      audio = new AudioContext({ latencyHint:'interactive' })
      buses = { mechanics:audio.createGain(), victory:audio.createGain() }
      for (const bus of Object.values(buses)) {
        bus.gain.value = 0
        bus.connect(audio.destination)
      }
    }
    levels()
    if (audio.state !== 'running') void audio.resume().catch(() => {})
  } catch { /* Вращение доступно и без Web Audio. */ }
}

export function changeSound(patch: Partial<Levels>) {
  useSound.setState(patch)
  const saving = readable && !globalStyle ? storage.saveSettings('sound', useSound.getState())
    .then(() => useSoundWarning.setState(''))
    .catch(() => useSoundWarning.setState('Громкость изменена только в этой вкладке.'))
    : undefined
  if (patch.muted) levels()
  else enableAudio()
  return saving
}

function attach(element: HTMLAudioElement, file?: File) {
  element.pause()
  if (element.src) URL.revokeObjectURL(element.src)
  if (file) element.src = URL.createObjectURL(file)
  else element.removeAttribute('src')
  element.load()
}

useTrack.subscribe((next, prev) => {
  for (const channel of ['music','mechanics','victory'] as const) {
    const current = next.files[next.selected[channel]]
    const before = prev.files[prev.selected[channel]]
    if (current !== before) {
      if (channel === 'mechanics') void prepareClick(current)
      else attach(players[channel], current)
    }
  }
})

function playbackError(error: unknown) {
  if (error instanceof DOMException && error.name === 'AbortError') return
  useTrack.setState({ warning:'Не удалось воспроизвести файл. Проверьте разрешение на звук в браузере.' })
}

export function stopPreview() {
  window.clearTimeout(previewEnd)
  if (preview.src) attach(preview)
  useTrack.setState({preview:''})
}

export function previewTrack(channel: Channel, index: number) {
  stopPreview()
  const file = useTrack.getState().files[index]
  if (!file) return
  previewChannel = channel
  levels()
  attach(preview,file)
  const id = channel + index
  useTrack.setState({preview:id})
  preview.onended = stopPreview
  void preview.play().then(() => {
    if (channel === 'mechanics' && useTrack.getState().preview === id)
      previewEnd = window.setTimeout(stopPreview,180)
  }).catch(error => {
    if (useTrack.getState().preview === id) stopPreview()
    playbackError(error)
  })
}

function playVictory() {
  const element = players.victory
  if (!element.src) return false
  element.currentTime = 0
  void element.play().catch(playbackError)
  return true
}

export function stopMusic() {
  generation++
  activeClick?.stop()
  activeClick = undefined
  for (const element of Object.values(players)) element.pause()
}

export function playMusic() {
  stopMusic()
  lastClick = -Infinity
  if (!player.src) return
  const token = generation
  try {
    fade = 1
    levels()
    player.currentTime = 0
    player.loop = true
    void player.play().catch(error => { if (generation === token) playbackError(error) })
  } catch (error) { playbackError(error) }
}

export function fadeMusic(remaining: number) {
  if (remaining >= 0.65 || player.paused) return
  fade = Math.max(0,remaining / 0.65)
  const sound = useSound.getState()
  player.volume = sound.volume * sound.music / 10000 * fade
}

function tone(bus: GainNode, frequency: number, end: number, length: number, peak: number, delay = 0) {
  const ctx = bus.context
  const t = ctx.currentTime + delay
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.frequency.setValueAtTime(frequency,t)
  osc.frequency.exponentialRampToValueAtTime(end,t + length)
  env.gain.setValueAtTime(0,t)
  env.gain.linearRampToValueAtTime(peak,t + Math.min(0.008,length / 12))
  env.gain.exponentialRampToValueAtTime(0.0001,t + length)
  osc.connect(env).connect(bus)
  osc.onended = () => { osc.disconnect(); env.disconnect() }
  osc.start(t)
  osc.stop(t + length)
}

export function tickSound(now: number) {
  if (useSound.getState().muted || !useSound.getState().mechanics || now - lastClick < 55) return
  const slow = Math.min(1,(now - lastClick) / 300)
  lastClick = now
  try {
    if (!buses || audio?.state !== 'running') return
    if (clickBuffer) {
      activeClick?.stop()
      const source = audio.createBufferSource()
      source.buffer = clickBuffer
      source.connect(buses.mechanics)
      source.onended = () => {
        source.disconnect()
        if (activeClick === source) activeClick = undefined
      }
      source.start()
      activeClick = source
      return
    }
    tone(buses.mechanics,1420,690,0.026,0.13 + slow * 0.09)
    tone(buses.mechanics,490,220,0.052,0.21 + slow * 0.1)
  } catch { /* Пропускаем недоступный эффект. */ }
}

export function winSound() {
  stopMusic()
  if (useSound.getState().muted || !useSound.getState().victory) return
  try {
    if (playVictory() || !buses) return
    const { victory } = buses
    for (const [i,hz] of [523.25,659.25,784,1046.5].entries()) {
      tone(victory,hz,hz,i === 3 ? 0.86 : 0.48,0.24,i * 0.095)
    }
  } catch { /* Результат не зависит от звука. */ }
}

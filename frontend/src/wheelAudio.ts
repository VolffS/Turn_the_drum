import { create } from 'zustand'
import { useTrack, type Channel } from './audioLibrary'
import { globalStyle } from './globalStyle'
import { storage } from './storage'
const defaults = { muted: false, volume: 65, music: 85, mechanics: 0, victory: 0, clickOffset: 0 }
export type Levels = typeof defaults

export const useSound = create<Levels>(() => defaults)
export const useSoundWarning = create<string>(() => '')
export function parseClickOffset(ms:unknown) {
  return typeof ms === 'number' && Number.isInteger(ms) && Math.abs(ms) <= 200 && ms % 5 === 0 ? ms : 0
}

let readable = false

export async function restoreSound() {
  try {
    const data = await storage.getSettings('sound')
    if (data !== undefined) {
      if (typeof data.muted !== 'boolean' || ![data.volume,data.music,data.mechanics,data.victory]
        .every(n => Number.isInteger(n) && n >= 0 && n <= 100)) throw new Error()
      useSound.setState({...data,clickOffset:parseClickOffset(data.clickOffset)})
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
let previewClick: AudioBufferSourceNode | undefined
let previewVersion = 0
let clickBuffer: AudioBuffer | undefined
let cancelClicks: (() => void) | undefined
let loadingClick = 0
let audio: AudioContext | undefined
let buses: { mechanics: GainNode; victory: GainNode } | undefined

// Для колеса и предпрослушивания берём до 180 мс от начала звука.
async function decodeClick(file:File) {
  const decoder = new OfflineAudioContext(1,1,48000)
  const decoded = await decoder.decodeAudioData(await file.arrayBuffer())
  const channels = Array.from({length:decoded.numberOfChannels}, (_,i) => decoded.getChannelData(i))
  const limit = Math.min(decoded.length, Math.ceil(decoded.sampleRate * 0.18))
  let start = 0
  while (start < decoded.length && channels.every(c => Math.abs(c[start]) < 0.002)) start++
  if (start === decoded.length) throw new Error()
  start = Math.max(0, start - Math.ceil(decoded.sampleRate * 0.001))
  const length = Math.min(limit, decoded.length - start)
  const clip = decoder.createBuffer(channels.length,length,decoded.sampleRate)
  channels.forEach((samples,i) => {
    const output = clip.getChannelData(i)
    output.set(samples.subarray(start,start+length))
    const tail = Math.min(length,Math.ceil(decoded.sampleRate * 0.004))
    for (let j = 0; j < tail; j++) output[length-1-j] *= j / tail
  })
  return clip
}

async function prepareClick(file?: File) {
  const version = ++loadingClick
  clickBuffer = undefined
  if (!file) return
  try {
    const clip = await decodeClick(file)
    if (version === loadingClick) clickBuffer = clip
  } catch {
    if (version === loadingClick) useTrack.setState({warning:'Не удалось подготовить щелчок. Используется стандартный звук.'})
  }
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
    .catch(() => useSoundWarning.setState('Настройки звука изменены только в этой вкладке.'))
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
  previewVersion++
  if (previewClick) {
    previewClick.onended = null
    previewClick.stop()
    previewClick.disconnect()
    previewClick = undefined
  }
  if (preview.src) attach(preview)
  useTrack.setState({preview:''})
}

export async function previewTrack(channel: Channel, index: number) {
  stopPreview()
  const version = previewVersion
  const { files, selected } = useTrack.getState()
  const file = files[index]
  if (!file) return
  previewChannel = channel
  useTrack.setState({preview:channel + index})
  try {
    if (channel === 'mechanics') {
      enableAudio()
      if (!audio || !buses) throw new Error()
      const clip = selected.mechanics === index && clickBuffer ? clickBuffer : await decodeClick(file)
      if (version !== previewVersion) return
      const source = audio.createBufferSource()
      previewClick = source
      source.buffer = clip
      source.connect(buses.mechanics)
      source.onended = stopPreview
      source.start()
      return
    }
    levels()
    attach(preview,file)
    preview.onended = stopPreview
    await preview.play()
  } catch (error) {
    if (version !== previewVersion) return
    stopPreview()
    playbackError(error)
  }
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
  cancelClicks?.()
  cancelClicks = undefined
  for (const element of Object.values(players)) element.pause()
}

export function playMusic() {
  stopMusic()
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

function tone(bus: GainNode, frequency: number, end: number, length: number, peak: number, t: number) {
  const ctx = bus.context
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

// Время начала вращения на шкале звука, уже с учётом задержки вывода.
function audioStart(ctx:AudioContext, started:number) {
  const stamp = ctx.getOutputTimestamp?.()
  if (stamp?.contextTime && stamp.performanceTime)
    return stamp.contextTime + (started - stamp.performanceTime) / 1000
  return ctx.currentTime + (started - performance.now()) / 1000 -
    (ctx.baseLatency || 0) - (ctx.outputLatency || 0)
}

export function scheduleClicks(spinStarted:number, times:number[]) {
  if (!times.length) return
  // Сдвигаем только звуковую шкалу, один раз на всё вращение.
  const started = spinStarted + useSound.getState().clickOffset
  let next = 0
  let timer:number | undefined
  let output:GainNode | undefined
  let previous:AudioBufferSourceNode | undefined
  const stop = () => {
    window.clearTimeout(timer)
    output?.disconnect()
    output = undefined
    previous = undefined
    // Вернуть в очередь только отменённые будущие атаки.
    const elapsed = performance.now() - started
    while (next > 0 && times[next-1] > elapsed) next--
  }
  const enabled = (sound:Levels) => !sound.muted && sound.mechanics > 0
  const unsubscribe = useSound.subscribe((state,before)=>{
    if (enabled(state) === enabled(before)) return
    stop()
    if (enabled(state)) schedule()
  })
  cancelClicks = () => {
    unsubscribe()
    stop()
  }

  function schedule() {
    const ctx = audio
    if (!enabled(useSound.getState()) || performance.now() > started + times[times.length-1]) return
    if (!ctx || !buses || ctx.state !== 'running') {
      stop()
      timer = window.setTimeout(schedule,40)
      return
    }
    try {
      if (!output) {
        output = ctx.createGain()
        output.connect(buses.mechanics)
      }
      const origin = audioStart(ctx,started)
      const now = ctx.currentTime
      // После отключения звука или паузы контекста не догоняем прошедшие границы.
      while (next < times.length && origin + times[next]/1000 < now - 0.01) next++
      // Таймер лишь пополняет очередь. Момент атаки задают часы Web Audio.
      while (next < times.length) {
        const time = origin + times[next] / 1000
        if (time > now + 0.15) break
        const gap = times[next] - (times[next-1] ?? -Infinity)
        next++
        const at = Math.max(time,now)
        if (clickBuffer) {
          previous?.stop(at)
          const source = ctx.createBufferSource()
          source.buffer = clickBuffer
          source.connect(output)
          source.onended = () => source.disconnect()
          source.start(at)
          previous = source
        } else {
          const slow = Math.min(1,gap/300)
          tone(output,1420,690,0.026,0.13 + slow * 0.09,at)
          tone(output,490,220,0.052,0.21 + slow * 0.1,at)
        }
      }
    } catch { /* Ошибка звукового устройства не прерывает вращение. */ }
    if (next < times.length) timer = window.setTimeout(schedule,30)
  }
  schedule()
}

export function winSound() {
  stopMusic()
  if (useSound.getState().muted || !useSound.getState().victory) return
  try {
    if (playVictory() || !buses) return
    const { victory } = buses
    const start = victory.context.currentTime
    for (const [i,hz] of [523.25,659.25,784,1046.5].entries()) {
      tone(victory,hz,hz,i === 3 ? 0.86 : 0.48,0.24,start + i * 0.095)
    }
  } catch { /* Результат не зависит от звука. */ }
}

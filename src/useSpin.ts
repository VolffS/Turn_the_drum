import { useEffect, useMemo, useRef, useState } from 'react'
import { useFilms } from './films'
import { choose, destination, layout, randomInteger, travel, underPointer, type Sector } from './spin'
import { useSpinSettings } from './spinSettings'
import { clickLeadMs, enableAudio, fadeMusic, playMusic, stopMusic, tickSound, winSound } from './wheelAudio'

export function useSpin() {
  const { films, weighted } = useFilms()
  const options = useSpinSettings()
  const { settings } = options
  const [duration, setDuration] = useState(0)
  const sectors = useMemo(() => layout(films, weighted, settings.split), [films, weighted, settings.split])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frame = useRef<number | null>(null)
  const musicTimer = useRef<number | undefined>(undefined)
  const [settled, setSettled] = useState(0)
  const [current, setCurrent] = useState<Sector>()
  const [winner, setWinner] = useState<Sector>()
  const [confirmed, setConfirmed] = useState(false)
  const [running, setRunning] = useState(false)

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    window.clearTimeout(musicTimer.current)
    stopMusic()
  }, [])

  function start(exclude = false) {
    const canvas = canvasRef.current
    if (!canvas || frame.current !== null || running || !sectors.length || options.error) return
    enableAudio()
    if (exclude && winner && sectors.length > 1) {
      useFilms.getState().update({ ...winner.film, enabled: false })
    }
    const state = useFilms.getState()
    const snapshot = exclude ? layout(state.films, state.weighted, settings.split) : sectors
    const selected = choose(state.films, state.weighted)
    const copies = snapshot.filter(s => s.film.id === selected?.id)
    const result = copies[randomInteger(0, copies.length - 1)]
    if (!result) return
    const seconds = settings.random ? randomInteger(Number(settings.min), Number(settings.max)) : Number(settings.fixed)
    setDuration(seconds)
    const { target, distance } = destination(result, settled, seconds)
    const rotate = (angle: number) => { canvas.style.transform = 'rotate(' + angle + 'rad)' }
    function finish(winning: Sector) {
      frame.current = null
      window.clearTimeout(musicTimer.current)
      rotate(target)
      setSettled(target)
      setWinner(winning)
      setConfirmed(false)
      setCurrent(undefined)
      setRunning(false)
      winSound()
    }
    if (snapshot.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish(result)
      return
    }
    setWinner(undefined)
    setRunning(true)
    canvas.title = ''
    playMusic()
    musicTimer.current = window.setTimeout(stopMusic, seconds * 1000)
    const started = performance.now()
    let last = underPointer(snapshot, settled)
    let soundSector = last
    let soundTime = 0
    setCurrent(last)
    const tick = (now: number) => {
      const t = Math.max(0, now - started) / (seconds * 1000)
      if (t >= 1) return finish(result)
      fadeMusic((1-t)*seconds)
      const angle = settled + distance * travel(t)
      rotate(angle)
      const sector = underPointer(snapshot, angle)
      // Учитываем задержку вывода звука отдельно от отрисовки и выбора фильма.
      soundTime = Math.max(soundTime, Math.min(1, t + clickLeadMs() / (seconds * 1000)))
      const audible = underPointer(snapshot, settled + distance * travel(soundTime))
      if (audible !== soundSector) {
        tickSound(now)
        soundSector = audible
      }
      if (sector !== last) {
        setCurrent(sector)
        last = sector
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  function split(value: number) {
    if (running || value === settings.split) return
    options.change({ split: value })
    const updated = winner && layout(films, weighted, value).find(s => s.film.id === winner.film.id)
    const angle = updated ? -Math.PI / 2 - (updated.start + updated.end) / 2 : 0
    if (canvasRef.current) canvasRef.current.style.transform = 'rotate(' + angle + 'rad)'
    setSettled(angle)
    setWinner(updated)
  }

  return { canvasRef, sectors, running, settled, start, winner, options, duration, split,
    confirmed, confirm: () => setConfirmed(true),
    pointed: current ?? winner ?? underPointer(sectors, settled) }
}

export type Spin = ReturnType<typeof useSpin>

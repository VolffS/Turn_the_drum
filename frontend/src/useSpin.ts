import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useFilms, type Film } from './films'
import { choose, destination, layout, randomInteger, travel, underPointer, type Sector } from './spin'
import { drawBracket, nextMatch, recordWin, type Bracket } from './tournament'
import { useSpinSettings } from './spinSettings'
import { clickLeadMs, enableAudio, fadeMusic, playMusic, stopMusic, tickSound, winSound } from './wheelAudio'

export function useSpin() {
  const { films:source, weighted } = useFilms()
  const [mode,setMode] = useState<'normal'|'elimination'|'tournament'>('normal')
  const elimination = mode === 'elimination'
  const [draw,setDraw] = useState<Bracket>()
  const final = draw && draw.stage === draw.rounds.length-1
  const pair = draw?.rounds[draw.stage][draw.index].pair
  const [automatic,setAutomatic] = useState(false)
  const [pause,setPause] = useState(3)
  const [remaining,setRemaining] = useState(3)
  const [removed,setRemoved] = useState<Film[]>([])
  const films = useMemo(()=>{
    if (pair) return pair
    if (!elimination) return source
    const out = new Set(removed.map(f=>f.id))
    return source.filter(f=>f.enabled && !out.has(f.id))
  },[source,removed,elimination,pair])
  const options = useSpinSettings()
  const { settings } = options
  const [duration, setDuration] = useState(0)
  const sectors = useMemo(() => layout(films, weighted, settings.split, elimination), [films, weighted, settings.split, elimination])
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

  const pending = !!winner && (draw ? !final : elimination && films.length > 1)
  const finished = !!winner && (draw ? !!final : elimination && films.length === 1)
  const progress = draw?.played ?? removed.length
  const inSession = mode !== 'normal' && (running || progress > 0 || !!winner)

  function clearResult() {
    setCurrent(undefined)
    setWinner(undefined)
    setConfirmed(false)
    setSettled(0)
    if (canvasRef.current) {
      canvasRef.current.style.transform = 'rotate(0rad)'
      canvasRef.current.title = ''
    }
  }

  function reset(nextMode = mode) {
    if (running) return
    if (inSession && !finished && !window.confirm('Сбросить раунды и вернуть всех участников на колесо?')) return
    clearResult()
    setRemoved([])
    setMode(nextMode)
    setDraw(nextMode === 'tournament' ? drawBracket(source) : undefined)
    if (nextMode !== mode) setAutomatic(false)
  }

  function advance() {
    if (running || !pending || !winner) return
    if (draw) {
      setDraw(nextMatch(draw))
      clearResult()
      return
    }
    const survivors = films.filter(f=>f.id !== winner.film.id)
    setRemoved([...removed,winner.film])
    clearResult()
    if (survivors.length === 1) {
      setWinner(layout(survivors,weighted,settings.split,true)[0])
      winSound()
    }
  }

  function start(exclude = false) {
    if (mode !== 'normal' && (exclude || pending || finished)) return
    const canvas = canvasRef.current
    if (!canvas || frame.current !== null || running || !sectors.length || options.error) return
    enableAudio()
    if (exclude && winner && sectors.length > 1) {
      useFilms.getState().update({ ...winner.film, enabled: false })
    }
    const state = useFilms.getState()
    const snapshot = exclude ? layout(state.films, state.weighted, settings.split) : sectors
    const selected = choose(elimination || draw ? films : state.films, state.weighted, elimination)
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
      if (draw) setDraw(recordWin(draw,winning.film))
      if (draw ? final : !elimination || films.length === 1) winSound()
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

  const waiting = automatic && pending && !options.error
  const onTimeout = useEffectEvent(() => {
    if (waiting) advance()
  })
  useEffect(() => {
    if (!waiting) return
    const deadline = performance.now() + pause * 1000
    setRemaining(pause)
    const timer = window.setInterval(() => {
      const left = Math.ceil((deadline - performance.now()) / 1000)
      if (left > 0) setRemaining(left)
      else {
        window.clearInterval(timer)
        onTimeout()
      }
    }, 100)
    return () => window.clearInterval(timer)
  }, [waiting,pause,progress])

  // Wait for React to render the rebuilt wheel before selecting the next sector.
  const resume = useEffectEvent(() => start())
  useEffect(() => {
    if (automatic && mode !== 'normal' && !running && !winner && progress && !options.error)
      resume()
  },[automatic,mode,running,winner,progress,options.error])

  function split(value: number) {
    if (running || value === settings.split) return
    options.change({ split: value })
    const updated = winner && layout(films, weighted, value, elimination).find(s => s.film.id === winner.film.id)
    const angle = updated ? -Math.PI / 2 - (updated.start + updated.end) / 2 : 0
    if (canvasRef.current) canvasRef.current.style.transform = 'rotate(' + angle + 'rad)'
    setSettled(angle)
    setWinner(updated)
  }

  return { films, weighted, mode, draw, elimination, removed, pending, finished, inSession, advance, reset,
    automatic, setAutomatic, pause, setPause, countdown: waiting ? remaining : undefined,
    canvasRef, sectors, running, settled, start, winner, options, duration, split,
    confirmed, confirm: () => setConfirmed(true),
    pointed: current ?? winner ?? underPointer(sectors, settled) }
}

export type Spin = ReturnType<typeof useSpin>

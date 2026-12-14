import { useEffect, useMemo, useRef, useState } from 'react'
import { useFilms } from './films'
import { choose, destination, layout, seconds, travel, underPointer, type Sector } from './spin'

export function useSpin() {
  const { films, weighted } = useFilms()
  const sectors = useMemo(() => layout(films, weighted), [films, weighted])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frame = useRef<number | null>(null)
  const [settled, setSettled] = useState(0)
  const [current, setCurrent] = useState<Sector>()
  const [winner, setWinner] = useState<Sector>()
  const [running, setRunning] = useState(false)

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
  }, [])

  function start(exclude = false) {
    const canvas = canvasRef.current
    if (!canvas || frame.current !== null || running || !sectors.length) return
    if (exclude && winner && sectors.length > 1) {
      useFilms.getState().update({ ...winner.film, enabled: false })
    }
    const state = useFilms.getState()
    const snapshot = exclude ? layout(state.films, state.weighted) : sectors
    const selected = choose(state.films, state.weighted)
    const result = snapshot.find(s => s.film.id === selected?.id)
    if (!result) return
    const { target, distance } = destination(result, settled)
    const rotate = (angle: number) => { canvas.style.transform = 'rotate(' + angle + 'rad)' }
    function finish(winning: Sector) {
      frame.current = null
      rotate(target)
      setSettled(target)
      setWinner(winning)
      setCurrent(undefined)
      setRunning(false)
    }
    if (snapshot.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish(result)
      return
    }
    setWinner(undefined)
    setRunning(true)
    canvas.title = ''
    const started = performance.now()
    let last: Sector | undefined
    const tick = (now: number) => {
      const t = Math.max(0, now - started) / (seconds * 1000)
      if (t >= 1) return finish(result)
      const angle = settled + distance * travel(t)
      rotate(angle)
      const sector = underPointer(snapshot, angle)
      if (sector !== last) {
        setCurrent(sector)
        last = sector
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  return { canvasRef, sectors, running, settled, start, winner,
    pointed: current ?? winner ?? underPointer(sectors, settled) }
}

export type Spin = ReturnType<typeof useSpin>

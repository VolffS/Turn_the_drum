import { createStore } from 'zustand/vanilla'
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { Film } from './filmModel'
import { useFilms } from './films'
import { replay, saveGame, useHistoryStatus, type Game, type Mode, type Round } from './history'
import { newId } from './id'
import { choose, crossingTimes, destination, layout, randomInteger, travel, underPointer, type Sector } from './spin'
import { drawBracket, nextMatch, recordWin, type Bracket } from './tournament'
import { useSpinSettings } from './spinSettings'
import { sectorTransition } from './sectorTransition'
import { enableAudio, fadeMusic, playMusic, scheduleClicks, stopMusic, winSound } from './wheelAudio'

export function useSpin() {
  const catalogFilms = useFilms(state => state.films)
  const catalogWeighted = useFilms(state => state.weighted)
  const [game,setGame] = useState<Game>()
  const weighted = game?.weighted ?? catalogWeighted
  const saving = useHistoryStatus(s => s.pending > 0)
  // Отмена удаления не меняет секторы уже начатой игры.
  const [roster,setRoster] = useState<Film[]>()
  const source = roster ?? catalogFilms
  const options = useSpinSettings()
  const { settings } = options
  const mode = game?.mode ?? settings.mode
  const elimination = mode === 'elimination'
  const [draw,setDraw] = useState<Bracket | undefined>(()=>mode === 'tournament' ? drawBracket(catalogFilms) : undefined)
  const final = draw && draw.stage === draw.rounds.length-1
  const pair = draw?.rounds[draw.stage][draw.index].pair
  const [manualResume,setManualResume] = useState(false)
  const automatic = !manualResume && settings.automatic
  const pause = settings.pause
  const [remaining,setRemaining] = useState(pause)
  function setAutomatic(value:boolean) {
    setManualResume(false)
    options.change({automatic:value})
  }
  function setPause(value:number) { options.change({pause:value}) }
  const [removed,setRemoved] = useState<Film[]>([])
  const films = useMemo(()=>{
    if (pair) return pair
    if (!elimination) return source
    const out = new Set(removed.map(f=>f.id))
    return source.filter(f=>f.enabled && !out.has(f.id))
  },[source,removed,elimination,pair])
  const [duration, setDuration] = useState(0)
  const sectors = useMemo(() => layout(films, weighted, settings.split, elimination), [films, weighted, settings.split, elimination])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const frame = useRef<number | null>(null)
  const musicTimer = useRef<number | undefined>(undefined)
  const [settled, setSettled] = useState(0)
  // Only the caption and pointer need to observe crossings during a spin.
  const [liveSector] = useState(() => createStore<Sector | undefined>(() => undefined))
  const [winner, setWinner] = useState<Sector>()
  const [confirmed, setConfirmed] = useState(false)
  const [running, setRunning] = useState(false)

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current)
    window.clearTimeout(musicTimer.current)
    stopMusic()
  }, [])

  const pending = !!winner && (draw ? !final : elimination && films.length > 1)
  const preview = useMemo(() => {
    if (!pending || !elimination || !winner) return
    const next = layout(films.filter(f => f.id !== winner.film.id), weighted, settings.split, true)
    return { sectors:next, transition:sectorTransition(sectors,next,settled) }
  }, [pending,elimination,winner,films,weighted,settings.split,sectors,settled])
  const finished = !!winner && (draw ? !!final : elimination && films.length === 1)
  const progress = draw?.played ?? removed.length
  const inSession = mode !== 'normal' && (!!game || running || progress > 0 || !!winner)
  const previousFilms = useRef(catalogFilms)
  useEffect(() => {
    if (previousFilms.current !== catalogFilms && mode === 'tournament' && !inSession)
      setDraw(drawBracket(catalogFilms))
    previousFilms.current = catalogFilms
  },[catalogFilms,mode,inSession])

  function clearResult(angle = 0) {
    liveSector.setState(undefined, true)
    setWinner(undefined)
    setConfirmed(false)
    setSettled(angle)
    if (canvasRef.current) {
      canvasRef.current.parentElement?.style.setProperty('--wheel-angle',angle+'rad')
      canvasRef.current.title = ''
    }
  }

  function restore(draft:Game) {
    if (running || inSession || saving) return
    const restored = replay(draft)
    clearResult()
    options.resume(draft.listId)
    setGame(draft)
    setManualResume(true)
    setRoster(draft.films)
    setDraw(restored.draw)
    setRemoved(restored.removed)
  }

  async function reset(nextMode = options.preferredMode) {
    if (running || saving) return
    if (inSession && !finished && game) {
      if (!window.confirm('Удалить незавершённую игру и все её раунды? Продолжить её будет нельзя.')) return
      if (!await saveGame({game,expected:game.rounds.length,discard:true})) return
    }
    options.newGame(nextMode)
    prepareGame(nextMode)
  }

  function prepareGame(nextMode:Mode) {
    clearResult()
    setGame(undefined)
    setRemoved([])
    setManualResume(false)
    setRoster(undefined)
    setDraw(nextMode === 'tournament' ? drawBracket(catalogFilms) : undefined)
  }

  function advance() {
    if (running || saving || !pending || !winner) return
    if (draw) {
      setDraw(nextMatch(draw))
      clearResult()
      return
    }
    setRemoved([...removed,winner.film])
    clearResult(preview?.transition.angle)
  }

  async function start(exclude = false) {
    if (useHistoryStatus.getState().pending) return
    if (mode !== 'normal' && (exclude || pending || finished)) return
    const canvas = canvasRef.current
    if (!canvas || frame.current !== null || running || !sectors.length || options.error) return
    enableAudio()
    if (exclude && winner && sectors.length > 1) {
      useFilms.getState().update({ ...winner.film, enabled: false })
    }
    const state = useFilms.getState()
    const snapshot = mode === 'normal' && state.films !== source
      ? layout(state.films, state.weighted, settings.split) : sectors
    const selected = choose(elimination || draw ? films : state.films, game?.weighted ?? state.weighted, elimination)
    const copies = snapshot.filter(s => s.film.id === selected?.id)
    if (!copies.length) return
    const result = copies[randomInteger(0, copies.length - 1)]
    if (mode === 'normal') setRoster(state.films)
    else if (!roster) setRoster(source)
    const seconds = settings.random ? randomInteger(Number(settings.min), Number(settings.max)) : Number(settings.fixed)
    const initial:Game = game ?? {
      schemaVersion:2, sessionId:newId(), mode, weighted, startedAt:new Date().toISOString(),
      listId:state.listId || 'legacy', listName:state.lists.find(l => l.id === state.listId)?.name ?? 'Основной список',
      films:(draw ? draw.rounds[0].flatMap(m => m.pair) : state.films.filter(f => f.enabled)).map(f => ({...f})),
      rounds:[],
    }
    if (!game && mode !== 'normal') {
      setRunning(true)
      if (!await saveGame({game:initial,expected:-1})) {
        setRunning(false)
        setRoster(undefined)
        return
      }
      setGame(initial)
    }
    const startedAt = new Date().toISOString()
    setDuration(seconds)
    const { target, distance } = destination(result, settled, seconds)
    const rotate = (angle: number) => { canvas.parentElement?.style.setProperty('--wheel-angle',angle+'rad') }
    function finish(winning: Sector, durationMs = 0) {
      frame.current = null
      window.clearTimeout(musicTimer.current)
      rotate(target)
      setSettled(target)
      const survivor = elimination && films.length === 2 ? films.find(f => f.id !== winning.film.id) : undefined
      if (survivor) setRemoved([...removed,winning.film])
      setWinner(survivor ? layout([survivor],weighted,settings.split,true)[0] : winning)
      setConfirmed(false)
      liveSector.setState(undefined, true)
      setRunning(false)
      if (draw) setDraw(recordWin(draw,winning.film))
      const round:Round = {
        startedAt, completedAt:new Date().toISOString(), seconds, durationMs,
        round:initial.rounds.length+1, resultId:winning.film.id,
        resultType:elimination && films.length > 1 ? 'elimination' : 'win',
        tournament:draw && {stage:draw.stage+1,match:draw.index+1},
      }
      const done = draw ? final : !elimination || films.length <= 2
      const updated = {...initial,rounds:[...initial.rounds,round],championId:done ? (survivor ?? winning.film).id : undefined}
      if (mode !== 'normal') setGame(updated)
      void saveGame({game:updated,expected:mode === 'normal' ? -1 : initial.rounds.length})
      if (done) winSound()
    }
    if (snapshot.length === 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finish(result)
      return
    }
    setWinner(undefined)
    setRunning(true)
    canvas.title = ''
    const clicks = crossingTimes(snapshot,settled,distance,seconds * 1000)
    playMusic()
    const started = performance.now()
    musicTimer.current = window.setTimeout(stopMusic, seconds * 1000)
    scheduleClicks(started,clicks)
    let last = underPointer(snapshot, settled)
    liveSector.setState(last, true)
    const tick = (now: number) => {
      const t = Math.max(0, now - started) / (seconds * 1000)
      if (t >= 1) return finish(result,Math.round(now-started))
      fadeMusic((1-t)*seconds)
      const angle = settled + distance * travel(t)
      rotate(angle)
      const sector = underPointer(snapshot, angle)
      if (sector !== last) {
        liveSector.setState(sector, true)
        last = sector
      }
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
  }

  const waiting = automatic && pending && !options.error && !saving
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
    realign(films,value)
  }

  function realign(participants: Film[], value: number) {
    const updated = winner && layout(participants, weighted, value, elimination).find(s => s.film.id === winner.film.id)
    const angle = updated ? -Math.PI / 2 - (updated.start + updated.end) / 2 : 0
    canvasRef.current?.parentElement?.style.setProperty('--wheel-angle',angle+'rad')
    setSettled(angle)
    setWinner(updated)
  }

  useEffect(() => {
    if (mode === 'normal' && confirmed && !running && roster && roster !== catalogFilms) {
      realign(catalogFilms,settings.split)
      setRoster(undefined)
    }
  },[mode,confirmed,running,roster,catalogFilms,settings.split])

  return { films, weighted, mode, draw, elimination, removed, pending, finished, inSession, advance, reset, restore, game, saving,
    automatic, setAutomatic, pause, setPause, countdown: waiting ? remaining : undefined,
    canvasRef, sectors, preview, running, settled, start, winner, options, duration, split,
    confirmed, confirm: () => setConfirmed(true),
    liveSector, pointed: winner ?? underPointer(sectors, settled) }
}

export type Spin = ReturnType<typeof useSpin>

import { useLayoutEffect, useRef } from 'react'
import type { Appearance } from './appearanceFormat'
import { neonPulse, smooth, waveSequence } from './neonPulse'
import type { Sector } from './spin'
import { drawFace } from './WheelCanvas'
import { sectorTransition } from './sectorTransition'
import type { WheelState } from './WheelDisc'
import s from './App.module.css'

type Style = Exclude<Appearance['eliminationEffect'], ''>
type Level = Exclude<Appearance['effectLevel'], 'off'>
type Context = CanvasRenderingContext2D
const strength = { minimal: .32, moderate: .64, full: 1 }
const clamp = (x:number) => Math.min(1, Math.max(0, x))
const shards = ['#ff7995', '#ffd575', '#67e9ca', '#ae9bff', '#ff9874']

function slice(ctx:Context, parts:Sector[]) {
  ctx.beginPath()
  for (const {start,end} of parts) {
    if (end <= start) continue

    ctx.moveTo(0,0)
    ctx.arc(0,0,294,start,end)
    ctx.closePath()
  }
}

function fragments(ctx:Context, parts:Sector[], rotation:number, t:number, amount:number, ash:boolean) {
  const count = Math.ceil(130 * amount)
  for (let i=0; i<count; i++) {
    const part = parts[i % parts.length]
    // Rotate the emission point with the wheel, but keep gravity in screen space.
    const angle = rotation + part.start + (part.end-part.start) * ((i * .618034) % 1)
    const radius = 85 + (i * 73 % 195)
    const v = clamp((t - (i % 9) * .018) * 1.2)
    const direction = i * 2.4
    const spread = (ash ? 55 : 165) * v
    ctx.save()
    ctx.translate(radius * Math.cos(angle) + spread * Math.cos(direction),
      radius * Math.sin(angle) + spread * Math.sin(direction) - 128*v + 214*v*v)
    ctx.rotate(direction + v * (ash ? 3 : 8))
    ctx.globalAlpha = amount * clamp(v * 10) * (1-v*v)
    if (ash) {
      ctx.fillStyle = i % 3 ? '#c1b6bb' : '#ff9961'
      const size = 1 + i % 4
      ctx.fillRect(-size/2,-size/2,size,size)
    } else {
      ctx.fillStyle = shards[i % shards.length]
      ctx.beginPath()
      ctx.moveTo(-5,-6)
      ctx.lineTo(6,1)
      ctx.lineTo(-2,8)
      ctx.fill()
    }
    ctx.restore()
  }
}

function animate(canvas:HTMLCanvasElement, source:HTMLCanvasElement, parts:Sector[],
  transition:ReturnType<typeof sectorTransition>, angle:number, style:Style, level:Level, pause: number | undefined) {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (motion.matches || !source.width || !parts.length) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const neon = style === 'neon'
  const extent = neon ? 800 : 640
  const size = Math.min(2000, Math.round(Math.min(1600,source.width)*extent/640))
  canvas.width = canvas.height = size
  ctx.setTransform(size/extent,0,0,size/extent,size/2,size/2)
  const amount = strength[level]
  const fullDuration = neon ? 3950 : 1550
  let start = performance.now()
  let duration = fullDuration
  let waveStart = start
  let waveDuration = waveSequence * 1000
  function setPause(seconds: number | undefined) {
    const now = performance.now()
    const progress = clamp((now-start)/duration)
    if (progress === 1) return
    // Keep the current frame when the countdown is restarted or stopped.
    const remaining = seconds === undefined ? Infinity : seconds * 1000 - 80
    duration = Math.min(fullDuration, remaining / (1-progress))
    start = now - progress * duration
    // Shorten the tail first. Only compress the waves if they cannot finish in time.
    const waveProgress = clamp((now-waveStart)/waveDuration)
    if (waveProgress < 1) {
      waveDuration = Math.min(waveSequence*1000, remaining/(1-waveProgress))
      waveStart = now - waveProgress*waveDuration
    }
  }
  setPause(pause)
  let frame = 0
  function stop() {
    cancelAnimationFrame(frame)
    motion.removeEventListener('change',stop)
    canvas.width = canvas.height = 0

  }
  const paint = (now:number) => {
    const t = clamp((now-start)/duration)
    if (t >= 1) return stop()
    // Mark the loss first, then close the gap from both sides at a fixed radius.
    const seconds = t * fullDuration / 1000
    const waveTime = (now-waveStart) * waveSequence / waveDuration
    const close = neon ? smooth((seconds-1.28)/1.32) : smooth((t-.12)/.88)
    const fade = neon ? smooth((seconds-1.1)/.92) : clamp((t-.18)*2.8)
    ctx.clearRect(-extent/2,-extent/2,extent,extent)
    if (neon && close === 1) {
      neonPulse(ctx,seconds,waveTime,amount,'loss')
      frame = requestAnimationFrame(paint)
      return
    }
    const sectors = transition.frame(close)
    const outgoing = sectors.filter(p => p.film.id === parts[0].film.id)
    ctx.save()
    ctx.rotate(angle)
    drawFace(ctx,sectors,angle,source.clientWidth,parts[0].film.id,fade)
    if (neon) {
      ctx.globalAlpha = .78 * amount * smooth(seconds/.42) * (1-close)
      ctx.fillStyle = '#040918'
      slice(ctx,sectors.filter(p => p.film.id !== parts[0].film.id))
      ctx.fill()
    }
    slice(ctx,outgoing)
    ctx.fillStyle = neon ? '#c32540' : '#e43155'
    ctx.globalAlpha = neon ? .93*amount*smooth(seconds/.42)*(1-fade) : .68 * amount * clamp(t*8) * (1-close)
    ctx.fill()
    ctx.globalAlpha = amount * (1-close)
    ctx.strokeStyle = ctx.shadowColor = neon ? '#ff7180' : '#ffabb2'
    ctx.shadowBlur = neon ? 22 : 4
    ctx.lineWidth = neon ? 4 : 2
    ctx.stroke()
    ctx.restore()

    if (neon) neonPulse(ctx,seconds,waveTime,amount,'loss')
    if (style === 'premiere' || style === 'confetti') {
      fragments(ctx,parts,angle,clamp((t-.14)/.86),amount,style === 'premiere')
    }
    frame = requestAnimationFrame(paint)
  }
  motion.addEventListener('change',stop)
  paint(start)
  return { stop, setPause }
}


export function EliminationEffects({ spin, style, level }: { spin:WheelState, style:Style, level:Level }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef(spin)
  const active = useRef<ReturnType<typeof animate>>(undefined)
  const pause = spin.pending && spin.automatic ? spin.pause : undefined
  useLayoutEffect(() => {
    const before = previous.current
    previous.current = spin
    // Подтверждение оставляет переход поверх обновлённого колеса.
    if (!spin.running && before.pending && !spin.pending &&
        spin.removed.length === before.removed.length + 1) return
    if (!spin.running && spin.pending === before.pending && spin.finished === before.finished &&
        spin.removed.length === before.removed.length) {
      if (before.automatic !== spin.automatic || before.pause !== spin.pause)
        active.current?.setPause(pause)
      return
    }
    active.current?.stop()
    active.current = undefined
    const final = spin.finished && spin.removed.length === before.removed.length + 1
    const out = spin.pending ? spin.winner?.film : final ? spin.removed.at(-1) : undefined
    const source = spin.canvasRef.current
    if (!source || !out) return
    const parts = before.sectors.filter(p => p.film.id === out.id && p.end > p.start)
    const transition = spin.preview?.transition ?? sectorTransition(before.sectors,spin.sectors,spin.settled)
    active.current = animate(canvas.current!,source,parts,transition,spin.settled,style,level,pause)
  }, [spin,style,level,pause])
  useLayoutEffect(() => () => active.current?.stop(), [])
  return <canvas ref={canvas} className={style === 'neon' ? s.departure+' '+s.neonCanvas : s.departure} aria-hidden="true"/>
}

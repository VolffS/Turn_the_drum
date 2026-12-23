import { useEffect, useEffectEvent, useRef } from 'react'
import type { Appearance, EffectStyle } from './appearanceFormat'
import { neonPulse } from './neonPulse'
import { turn } from './spin'
import s from './App.module.css'

type Style = Exclude<EffectStyle, ''>
type Level = Exclude<Appearance['effectLevel'], 'off'>
type Context = CanvasRenderingContext2D
const paper = ['#ff759e','#ffd56b','#74edce','#92acff','#cc89ff']
const density = { minimal: .24, moderate: .58, full: 1 }
const clamp = (x:number) => Math.min(1, Math.max(0, x))

// Stable particle positions, independent of the draw and the display refresh rate.
function sample(i:number) {
  const n = Math.sin(i * 12.9898 + 78.233) * 43758.5453
  return n - Math.floor(n)
}

function premiere(c:Context, t:number, amount:number) {
  const gold = c.createLinearGradient(0, 0, 0, 320)
  gold.addColorStop(0, '#ffb33100')
  gold.addColorStop(.74, '#ffcd5b')
  gold.addColorStop(1, '#ffe29b00')
  c.save()
  c.rotate(t * .095)
  c.fillStyle = gold
  const alpha = c.globalAlpha
  for (let i=0; i<18; i++) {
    c.rotate(turn / 18)
    c.globalAlpha = alpha * (.29 + .16 * Math.sin(i + t * 3))
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(-27, 320)
    c.lineTo(27, 320)
    c.fill()
  }
  c.restore()
  for (let i=0; i<155 * amount; i++) {
    const age = t - sample(i) * 1.45
    if (age <= 0) continue
    const a = i * 2.4
    const r = 145 + sample(i+21) * 110 + age * 32
    const size = 1.5 + 5 * sample(i+45)
    c.save()
    c.translate(Math.cos(a) * r, Math.sin(a) * r - age * 24)
    c.globalAlpha *= clamp(age * 5) * (.66 + .34 * Math.sin(age * 6 + i))
    c.fillStyle = i % 3 ? '#ffce59' : '#fff4d6'
    c.beginPath()
    for (let j=0; j<8; j++) {
      const d = j % 2 ? size * .24 : size
      c.lineTo(Math.cos(j * turn / 8) * d, Math.sin(j * turn / 8) * d)
    }
    c.fill()
    c.restore()
  }
}

function confetti(c:Context, t:number, amount:number) {
  for (let i=0; i<190 * amount; i++) {
    const age = t - (i % 2) * .32 - sample(i) * .24
    if (age <= 0) continue
    const speed = sample(i+123)
    const x = (i % 2 ? 1 : -1) * (312 - age * (65 + speed * 214))
    const y = 110 - age * (465 + sample(i+22) * 290) + 360 * age * age
    c.save()
    c.translate(x, y)
    c.rotate(i + age * 6)
    c.fillStyle = paper[i % paper.length]
    c.fillRect(-3, -6, 6 * Math.cos(i + age * 7), 6 + 8 * speed)
    c.restore()
  }
}

function minimal(c:Context, t:number) {
  const v = clamp(t / 1.1)
  c.globalAlpha *= 1 - v
  const halo = c.createRadialGradient(0, 0, 190, 0, 0, 316)
  halo.addColorStop(0, '#d7eaff00')
  halo.addColorStop(.8, '#d7eaff66')
  halo.addColorStop(1, '#d7eaff00')
  c.fillStyle = halo
  c.fillRect(-316, -316, 632, 632)
  c.strokeStyle = '#e2efff'
  c.lineWidth = 2
  c.beginPath()
  c.arc(0, 0, 277 + v * 39, 0, turn)
  c.stroke()
}

const render = { premiere, confetti, minimal }

export function VictoryEffects({ style, level, onComplete }: { style:Style, level:Level, onComplete:()=>void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const complete = useEffectEvent(onComplete)
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return complete()
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return complete()
    const size = Math.min(1600, Math.round(canvas.clientWidth * window.devicePixelRatio))
    canvas.width = canvas.height = size
    const extent = style === 'neon' ? 800 : 640
    ctx.setTransform(size/extent, 0, 0, size/extent, size/2, size/2)
    const duration = style === 'minimal' ? 1.1 : style === 'confetti' ? 3 : 3.95
    const start = performance.now()
    let frame = 0
    const stop = () => {
      cancelAnimationFrame(frame)
      ctx.clearRect(-extent/2, -extent/2, extent, extent)
    }
    const paint = (now:number) => {
      const t = (now - start) / 1000
      ctx.clearRect(-extent/2, -extent/2, extent, extent)
      if (t >= duration) return complete()
      ctx.save()
      ctx.globalAlpha = clamp(t / .2) * clamp((duration - t) / 1.35)
      if (style === 'neon') neonPulse(ctx,t,t,1,'win')
      else render[style](ctx, t, density[level])
      ctx.restore()
      frame = requestAnimationFrame(paint)
    }
    const reduce = () => { stop(); complete() }
    motion.addEventListener('change', reduce)
    frame = requestAnimationFrame(paint)
    return () => {
      motion.removeEventListener('change', reduce)
      stop()
    }
  }, [style, level])
  return <div className={s.victoryBounds} aria-hidden="true">
    <canvas className={style === 'neon' ? s.victory+' '+s.neonCanvas : s.victory} ref={ref}/>
  </div>
}

import React, { useLayoutEffect, useMemo, useRef } from 'react'
import { distribution, type Film } from './films'

const turn = Math.PI * 2
const radius = 294

function layout(films: Film[], weighted: boolean) {
  const { active, probability, chance } = distribution(films, weighted)
  if (!active.length) return []
  // В исходном положении середина первого сектора находится под указателем.
  const origin = -Math.PI / 2 - probability(active[0]) * Math.PI
  let end = origin
  return active.map((film, index) => {
    const start = end
    end = index === active.length - 1 ? origin + turn :
      Math.min(origin + turn, start + probability(film) * turn)
    return { film, start, end, chance: chance(film) }
  })
}

type Sector = ReturnType<typeof layout>[number]

function textColor(hex: string) {
  const [r,g,b] = [1,3,5].map(i => {
    const v = parseInt(hex.slice(i,i+2),16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126*r + 0.7152*g + 0.0722*b > 0.179 ? '#080b12' : '#fff'
}

function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text
  const chars = Array.from(text)
  let low = 0, high = chars.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (ctx.measureText(chars.slice(0,mid).join('') + '…').width <= width) low = mid
    else high = mid - 1
  }
  return chars.slice(0,low).join('') + '…'
}

function draw(canvas: HTMLCanvasElement, sectors: Sector[]) {
  const size = canvas.getBoundingClientRect().width
  if (!size) return
  const pixels = Math.round(size * window.devicePixelRatio)
  canvas.width = canvas.height = pixels
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.translate(pixels/2, pixels/2)
  ctx.scale(pixels/640, pixels/640)
  ctx.beginPath()
  ctx.arc(0,0,radius,0,turn)
  ctx.fillStyle = '#1c2230'
  ctx.fill()
  ctx.clip()

  for (const { film, start, end } of sectors) {
    if (end <= start) continue
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.arc(0,0,radius,start,end)
    ctx.closePath()
    ctx.fillStyle = film.color
    ctx.fill()
  }
  const shade = ctx.createRadialGradient(0,0,0,0,0,radius)
  shade.addColorStop(0,'#0003')
  shade.addColorStop(0.45,'#0000')
  shade.addColorStop(0.92,'#0000')
  shade.addColorStop(1,'#0003')
  ctx.fillStyle = shade
  ctx.fillRect(-radius,-radius,2*radius,2*radius)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, {film,start,end}] of sectors.entries()) {
    const span = end - start
    const prev = sectors[(i + sectors.length - 1) % sectors.length]
    const line = Math.min(1.6, 55 * span, 55 * (prev.end - prev.start))
    if (sectors.length > 1 && line > 0.4) {
      ctx.beginPath()
      ctx.moveTo(0,0)
      ctx.lineTo(radius*Math.cos(start), radius*Math.sin(start))
      ctx.strokeStyle = '#ffffffce'
      ctx.lineWidth = line
      ctx.stroke()
    }
    const angle = (start + end)/2
    const wide = span >= 0.85
    const font = Math.min(23, Math.max(18, 7800/size))
    const compact = !wide && span * 85 < font * 1.35
    if (compact && span * 235 < font * 1.35) continue
    const distance = compact ? 248 : 182
    ctx.save()
    ctx.translate(distance*Math.cos(angle), distance*Math.sin(angle))
    const rotation = wide ? angle + Math.PI/2 : angle
    ctx.rotate(rotation + (Math.cos(rotation) < 0 ? Math.PI : 0))
    ctx.fillStyle = textColor(film.color)
    ctx.font = '800 ' + font + 'px "Manrope Variable", sans-serif'
    const width = wide ? Math.min(320, 314*Math.tan(Math.min(span,Math.PI)/2)) : 188
    ctx.fillText(compact ? String(i+1) : fit(ctx,film.title,width),0,0)
    ctx.restore()
  }
}

export default function WheelCanvas({ films, weighted }: { films: Film[]; weighted: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const sectors = useMemo(() => layout(films,weighted), [films,weighted])
  useLayoutEffect(() => {
    const canvas = ref.current!
    const redraw = () => draw(canvas,sectors)
    const observer = new ResizeObserver(redraw)
    observer.observe(canvas)
    window.addEventListener('resize',redraw)
    document.fonts.addEventListener('loadingdone',redraw)
    redraw()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize',redraw)
      document.fonts.removeEventListener('loadingdone',redraw)
    }
  }, [sectors])

  return <canvas ref={ref} role="img" aria-label={'Колесо фильмов. Участников: ' + sectors.length}
    onPointerMove={event => {
      const canvas = event.currentTarget
      const box = canvas.getBoundingClientRect()
      const x = (event.clientX - box.left) * 640 / box.width - 320
      const y = (event.clientY - box.top) * 640 / box.height - 320
      const r = Math.hypot(x,y)
      const origin = sectors[0]?.start ?? 0
      const angle = origin + (Math.atan2(y,x) - origin + turn) % turn
      const hit = r > 61 && r <= radius && sectors.find(s => angle >= s.start && angle < s.end)
      canvas.title = hit ? hit.film.title + ' · ' + hit.chance : ''
    }}/>
}

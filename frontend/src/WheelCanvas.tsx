import React, { useLayoutEffect, useMemo } from 'react'
import { turn, type Sector } from './spin'
import { useAppearance } from './appearance'
import { faceScale } from './WheelRim'
import s from './App.module.css'

const radius = 294
const minFont = 18
const fitsNumber = (span: number, font: number) => span * 235 >= font * 1.35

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

function draw(canvas: HTMLCanvasElement, sectors: Sector[], settled: number) {
  const size = canvas.clientWidth
  if (!size) return
  const pixels = Math.round(size * window.devicePixelRatio)
  canvas.width = canvas.height = pixels
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.translate(pixels/2, pixels/2)
  ctx.scale(pixels/640, pixels/640)
  drawFace(ctx,sectors,settled,size)
}

export function drawFace(ctx: CanvasRenderingContext2D, sectors: Sector[], settled: number, size: number,
  outgoing?: Sector['film']['id'], fade = 0) {
  ctx.beginPath()
  ctx.arc(0,0,radius,0,turn)
  ctx.fillStyle = '#1c2230'
  ctx.fill()
  ctx.strokeStyle = '#cdd5e8'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.clip()

  for (const { film, start, end } of sectors) {
    if (end <= start) continue
    ctx.beginPath()
    ctx.moveTo(0,0)
    ctx.arc(0,0,radius,start,end)
    ctx.closePath()
    ctx.fillStyle = film.color
    ctx.globalAlpha = film.id === outgoing ? 1-fade : 1
    ctx.fill()
  }
  ctx.globalAlpha = 1
  const shade = ctx.createRadialGradient(0,0,0,0,0,radius)
  shade.addColorStop(0,'#0003')
  shade.addColorStop(0.45,'#0000')
  shade.addColorStop(0.92,'#0000')
  shade.addColorStop(1,'#0003')
  ctx.fillStyle = shade
  ctx.fillRect(-radius,-radius,2*radius,2*radius)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const [i, {film,start,end,number}] of sectors.entries()) {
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
    const font = Math.min(23, Math.max(minFont, 7800/size))
    const compact = !wide && span * 85 < font * 1.35
    if (compact && !fitsNumber(span, font)) continue
    const distance = compact ? 248 : 182
    ctx.save()
    if (film.id === outgoing) ctx.globalAlpha = 1-fade
    ctx.translate(distance*Math.cos(angle), distance*Math.sin(angle))
    const rotation = wide ? angle + Math.PI/2 : angle
    ctx.rotate(rotation + (Math.cos(rotation + settled) < 0 ? Math.PI : 0))
    ctx.fillStyle = textColor(film.color)
    ctx.font = '800 ' + font + 'px "Manrope Variable", sans-serif'
    const width = wide ? Math.min(320, 314*Math.tan(Math.min(span,Math.PI)/2)) : 188
    ctx.fillText(compact ? String(number) : fit(ctx,film.title,width),0,0)
    ctx.restore()
  }
}

export default function WheelCanvas({ sectors, canvasRef, settled, running }: {
  sectors: Sector[]
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  settled: number
  running: boolean
}) {
  const { rim, chances } = useAppearance(state => state.theme)
  useLayoutEffect(() => {
    if (!running) canvasRef.current?.parentElement?.style.setProperty('--wheel-angle',settled+'rad')
  }, [canvasRef, running, settled, sectors])
  // Rotation only affects the orientation of labels, never the sector fills.
  const hasLabels = useMemo(() => sectors.some(s => fitsNumber(s.end - s.start, minFont)), [sectors])
  const labelAngle = hasLabels ? settled : 0
  useLayoutEffect(() => {
    const canvas = canvasRef.current!
    let width = 0, ratio = 0
    const redraw = () => {
      width = canvas.clientWidth
      ratio = window.devicePixelRatio
      draw(canvas,sectors,labelAngle)
    }
    const resize = () => {
      if (width !== canvas.clientWidth || ratio !== window.devicePixelRatio) redraw()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    window.addEventListener('resize',resize)
    if (hasLabels) document.fonts.addEventListener('loadingdone',redraw)
    redraw()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize',resize)
      document.fonts.removeEventListener('loadingdone',redraw)
    }
  }, [sectors, canvasRef, labelAngle, hasLabels])

  return <canvas ref={canvasRef} className={s.face} style={{pointerEvents: running ? "none" : "auto"}} role="img" aria-label={'Колесо выбора. Секторов: ' + sectors.length}
    onPointerMove={event => {
      const canvas = event.currentTarget
      const box = canvas.parentElement!.getBoundingClientRect()
      const x = (event.clientX - box.left) * 640 / box.width - 320
      const y = (event.clientY - box.top) * 640 / box.height - 320
      const r = Math.hypot(x,y)
      const origin = sectors[0]?.start ?? 0
      const angle = origin + (Math.atan2(y,x) - settled - origin + 2 * turn) % turn
      const hit = r > 61 && r <= radius*faceScale(rim) && sectors.find(s => angle >= s.start && angle < s.end)
      canvas.title = hit ? hit.film.title + (chances ? ' · ' + hit.chance : '') : ''
    }}/>
}


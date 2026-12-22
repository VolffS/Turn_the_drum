import React, { useLayoutEffect, useRef } from 'react'
import PointerArt from './PointerArt'
import { faceScale } from './WheelRim'
import { turn, underPointer, type Sector } from './spin'
import type { WheelState } from './WheelDisc'
import type { Appearance, EffectStyle } from './appearanceFormat'
import { useAppearance } from './appearance'
import s from './App.module.css'

function wedge({ start, end }: Sector) {
  const point = (angle: number) => [294 * Math.cos(angle), 294 * Math.sin(angle)].join(' ')
  return `M0 0 L${point(start)} A294 294 0 ${end - start > Math.PI ? 1 : 0} 1 ${point(end)} Z`
}

const travel = { premiere:12, neon:7, confetti:16, minimal:5 }
const outline = { premiere:'#ffca72', neon:'#52e5ff', confetti:'#ff8eb2', minimal:'#a3bfff' }
const strength = { minimal:.48, moderate:.72, full:1 }

export function WinningSector({ spin, style, level }: {
  spin:WheelState
  style:Exclude<EffectStyle,''>
  level:Exclude<Appearance['effectLevel'],'off'>
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { canvasRef, settled, sectors, winner } = spin
  useLayoutEffect(() => {
    const source = canvasRef.current
    const canvas = ref.current!
    const sector = underPointer(sectors,settled)
    if (!source || !sector || sector.film.id !== winner?.film.id || sector.end-sector.start >= turn-1e-9) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const path = new Path2D(wedge(sector))
    const mid = (sector.start+sector.end)/2
    const start = performance.now()
    let frame = 0
    function stop() {
      cancelAnimationFrame(frame)
      canvas.width = canvas.height = 0
    }
    const draw = () => {
      cancelAnimationFrame(frame)
      if (motion.matches || !source.width) return stop()
      const size = source.width
      if (canvas.width !== size) canvas.width = canvas.height = size
      const t = Math.min(1,(performance.now()-start)/420)
      const distance = travel[style]*strength[level]*t*t*(3-2*t)
      ctx.setTransform(size/640,0,0,size/640,size/2,size/2)
      ctx.clearRect(-320,-320,640,640)
      ctx.save()
      ctx.rotate(settled)
      // Cover the original wedge, then move its artwork and label as one piece.
      ctx.fillStyle = '#101523'
      ctx.fill(path)
      ctx.strokeStyle = '#101523'
      ctx.lineWidth = 3
      ctx.stroke(path)
      ctx.translate(distance*Math.cos(mid),distance*Math.sin(mid))
      ctx.save()
      ctx.clip(path)
      ctx.drawImage(source,-320,-320,640,640)
      ctx.fillStyle = '#ffffff22'
      ctx.fill(path)
      ctx.restore()
      ctx.strokeStyle = outline[style]
      ctx.lineJoin = 'round'
      ctx.stroke(path)
      ctx.restore()
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    const observer = new ResizeObserver(draw)
    observer.observe(source)
    document.fonts.addEventListener('loadingdone',draw)
    motion.addEventListener('change',draw)
    draw()
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener('loadingdone',draw)
      motion.removeEventListener('change',draw)
      stop()
    }
  }, [canvasRef,settled,sectors,winner,style,level])
  return <canvas className={s.winningSector} ref={ref} aria-hidden="true"/>
}

function SectorAccent({ spin }: { spin: WheelState }) {
  const style = useAppearance(state => state.theme.winEffect)
  const color = style ? outline[style] : 'white'
  if (spin.elimination && spin.pending) return null
  const sector = underPointer(spin.sectors, spin.settled)
  if (!sector || sector.film.id !== spin.winner?.film.id) return null
  const span = sector.end - sector.start
  if (span >= turn - 1e-9) return <circle r="292" fill="none" stroke={color} strokeWidth="4"/>
  const copies = spin.sectors.filter(part => part.film.id === sector.film.id && part.end > part.start)
  const highlights = copies.map(wedge).join(' ')
  return <g transform={`rotate(${spin.settled * 360 / turn})`}>
    <path d={'M294 0 A294 294 0 1 1 -294 0 A294 294 0 1 1 294 0 Z ' + highlights}
      fillRule="evenodd" fill="#060915" fillOpacity=".52"/>
    {copies.length > 1 && <path d={highlights} fill="white" fillOpacity=".07" stroke={color} strokeOpacity=".6" strokeWidth="1.5"/>}
    <path className={spin.draw && spin.pending ? s.pairWinner : undefined}
      d={wedge(sector)} fill="white" fillOpacity=".13" stroke={color} strokeWidth="3" strokeLinejoin="round"/>
  </g>
}

export function WheelEffects({ spin }: { spin: WheelState }) {
  const scale = useAppearance(state=>faceScale(state.theme.rim))
  return <svg className={s.effects} viewBox="-320 -320 640 640" aria-hidden="true">
    {spin.running
      ? <circle className={s.sweep} r="309" pathLength="100" strokeDasharray="12 38" strokeLinecap="round"/>
      : <g transform={'scale('+scale+')'}><SectorAccent spin={spin}/></g>}
    <circle className={s.rim} r="309"/>
  </svg>
}

export function WheelPointer({ spin, enabled }: { spin: WheelState, enabled: boolean }) {
  const theme = useAppearance(state=>state.theme)
  const ref = useRef<SVGGElement>(null)
  const boundary = spin.pointed?.start
  const previous = useRef<number | undefined>(undefined)
  useLayoutEffect(() => {
    const pointer = ref.current!
    const last = previous.current
    previous.current = enabled && spin.running ? boundary : undefined
    if (!enabled || !spin.running) {
      pointer.getAnimations().forEach(animation => animation.cancel())
      return
    }
    if (last === undefined || last === boundary || pointer.getAnimations().length ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    pointer.animate([
      { transform: 'rotate(0deg)' },
      { transform: 'rotate(-6deg)', offset: .28 },
      { transform: 'rotate(0deg)' },
    ], { duration: 135, easing: 'ease-out' })
  }, [enabled, spin.running, boundary])
  return <g transform="translate(0 -308)">
    <g ref={ref} style={{transformOrigin:'0px 0px'}}>
      <PointerArt theme={theme}/>
    </g>
  </g>
}

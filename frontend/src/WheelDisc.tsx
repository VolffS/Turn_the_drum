import WheelCanvas from './WheelCanvas'
import { WheelEffects, WheelPointer, WinningSector } from './WheelEffects'
import { VictoryEffects } from './VictoryEffects'
import { EliminationEffects } from './EliminationEffects'
import type { CSSProperties, ReactNode } from 'react'
import { useState } from 'react'
import { WheelRim, faceScale } from './WheelRim'
import { useAppearance } from './appearance'
import type { Spin } from './useSpin'
import s from './App.module.css'

export type WheelState = Pick<Spin,
  'canvasRef' | 'sectors' | 'settled' | 'running' | 'winner' | 'confirmed' | 'mode' |
  'elimination' | 'preview' | 'pending' | 'finished' | 'removed' | 'automatic' | 'pause' |
  'draw' | 'films'> & Partial<Pick<Spin, 'liveSector'>>

export default function WheelDisc({ spin, center, result }: {
  spin: WheelState
  center: ReactNode
  result: ReactNode
}) {
  const showingResult = spin.winner && !spin.confirmed
  const [completed, setCompleted] = useState(false)
  if (!spin.winner && completed) setCompleted(false)
  const showEffect = spin.winner && (!spin.confirmed || !completed)
  const { effectLevel, eliminationEffect, winEffect, rim, rimText, rimSeparator, rotateText } = useAppearance(state => state.theme)
  const style = spin.elimination && spin.films.length > 1 ? eliminationEffect : winEffect
  const effects = effectLevel !== 'off' && (spin.running || (showEffect && !!style))
  return <div className={s.disc} data-effects={effects ? effectLevel : undefined}
    style={{'--face-scale':faceScale(rim)} as CSSProperties}>
    <div className={s.rotor}>
      <WheelRim rim={rim} rimText={rimText} rimSeparator={rimSeparator} rotateText={rotateText}/>
      {spin.elimination && eliminationEffect && effectLevel !== 'off' &&
        <EliminationEffects spin={spin} style={eliminationEffect} level={effectLevel}/>}
      <WheelCanvas canvasRef={spin.canvasRef} sectors={spin.preview?.sectors ?? spin.sectors} running={spin.running}
        settled={spin.preview?.transition.angle ?? spin.settled}/>
    </div>
    {effects && <WheelEffects spin={spin}/>}
    {showEffect && !spin.running && !spin.pending && winEffect && effectLevel !== 'off' &&
      <>
        {spin.mode !== 'tournament' && <WinningSector spin={spin} style={winEffect} level={effectLevel}/>}
        <VictoryEffects style={winEffect} level={effectLevel} onComplete={() => setCompleted(true)}/>
      </>}
    {showingResult && result}
    <svg className={s.pointer} viewBox="-320 -320 640 640" aria-hidden="true">
      {!showingResult && <>
        <circle r="61" fill="#121522" stroke="#fff" strokeWidth="3"/>
        <circle r="52" fill="#202536" stroke="#424a60"/>
      </>}
      <WheelPointer spin={spin} enabled={effectLevel === 'full' || effectLevel === 'moderate'}/>
    </svg>
    {!showingResult && <div className={s.hub}>{center}</div>}
  </div>
}

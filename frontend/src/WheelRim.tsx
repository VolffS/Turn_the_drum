import { memo, useId, useMemo } from 'react'
import { rimDefaults, type RimSettings, type RimStyle } from './appearanceFormat'
import s from './App.module.css'

export function faceScale(rim:RimStyle) {
  return ({ticks:294,off:294,lights:282,text:279,credits:267})[rim] / 294
}

function Lettering({rim,rimText,rimSeparator}:RimSettings) {
  const id = useId()
  const radius = rim === 'credits' ? 283 : 294
  const text = rimText.trim().replace(/\s+/gu,' ') || rimDefaults.rimText
  const {count,size} = useMemo(()=>{
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = 'bold 16px system-ui, sans-serif'
    const width = ctx.measureText(text).width + Array.from(text).length * 1.5
    const circumference = 2*Math.PI*radius
    return {
      count:Math.max(1,Math.min(16,Math.floor(circumference/(width+52)))),
      size:Math.min(16,16*(circumference-52)/width),
    }
  },[text,radius])
  const r = radius - size*.36
  return <g>
    <defs>
      <path id={id} d={`M0 ${-r} a${r} ${r} 0 1 1 0 ${2*r} a${r} ${r} 0 1 1 0 ${-2*r}`}/>
    </defs>
    {Array.from({length:count},(_,i)=><g key={i}>
      <text fill="#f3f7ff" fontFamily="system-ui,sans-serif" fontSize={size} fontWeight="700"
        letterSpacing={size*.09} textAnchor="middle">
        <textPath href={'#'+id} startOffset={((i+.5)*100/count)+'%'}>{text}</textPath>
      </text>
      <text transform={'rotate('+i*360/count+')'} textAnchor="middle" y={-radius+5}
        fill="var(--blue,#9cd8ff)" fontSize="16">{rimSeparator}</text>
    </g>)}
  </g>
}

export const WheelRim = memo(function WheelRim(props:RimSettings & {sample?:boolean}) {
  const {rim,sample} = props
  const radius = 294*faceScale(rim)
  const lettering = rim === 'text' || rim === 'credits'
  const fixedText = lettering && !sample && !props.rotateText
  const artwork = <svg aria-hidden="true"
    viewBox={sample ? '-105 -316 210 77' : '-320 -320 640 640'}>
    <circle r="309" fill={rim === 'off' || rim === 'ticks' ? 'none' : '#121b2c'}
      stroke={rim === 'off' || rim === 'ticks' ? '#424959' : 'var(--blue,#9cd8ff)'} strokeWidth="2"/>
    {sample && <circle r={radius} fill="#288f91" stroke="#cdd5e8" strokeWidth="3"/>}
    <g>
      {rim === 'ticks' && Array.from({length:120},(_,i)=>i%10 === 0
        ? <rect key={i} transform={'rotate('+i*3+')'} x="-1.5" y="-306" width="3" height="8" fill="#edf3ff"/>
        : <rect key={i} transform={'rotate('+i*3+')'} x="-1" y="-304" width="2" height="4" fill="#aab4ca"/>)}
      {rim === 'lights' && Array.from({length:56},(_,i)=>
        <g key={i} transform={'rotate('+i*360/56+') translate(0 -296)'}>
          <circle r="8" opacity=".23" fill={i%2 ? 'var(--blue,#9cd8ff)' : '#ffd283'}/>
          <circle r="5.6" fill={i%2 ? 'var(--blue,#9cd8ff)' : '#ffd283'}/>
          <circle r="2.6" fill="white"/>
        </g>)}
      {rim === 'credits' && Array.from({length:96},(_,i)=>
        <rect key={i} transform={'rotate('+i*360/96+')'} x="-5" y="-305" width="10" height="5" rx="1" fill="#aabbd2"/>)}
    </g>
    {lettering && !fixedText && <Lettering {...props}/>}
  </svg>
  if (sample) return artwork
  // Rotate a full-size square around the same center as the canvas.
  return <>
    <div className={s.wheelRim+' '+s.rimSpin}>{artwork}</div>
    {fixedText && <svg className={s.wheelRim} viewBox="-320 -320 640 640" aria-hidden="true">
      <Lettering {...props}/>
    </svg>}
  </>
})

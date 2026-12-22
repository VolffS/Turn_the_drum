import type { Appearance, PointerStyle } from './appearanceFormat'

export default function PointerArt({theme,style=theme.pointer}:{
  theme:Appearance; style?:PointerStyle
}) {
  const side = 46 * theme.pointerSize / 100
  const top = -Math.min(side / 2,19)
  return <g fill="#fff" stroke="#161c2e" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    {style === 'drop' && <>
      <path d="M-19 -1 Q-22 -17 0 -17 Q22 -17 19 -1 L0 42Z"/>
      <circle r="6" fill="var(--accent)" stroke="none"/>
    </>}
    {style === 'lever' && <>
      <path d="M-12 0Q-12 -14 0 -14Q12 -14 12 0L6 34L0 42L-6 34Z" fill="#dee7f3"/>
      <path d="M0 14V32" stroke="#5d7593" strokeWidth="4"/>
      <circle r="10" fill="var(--accent)"/>
      <circle r="4" fill="#19233b" stroke="none"/>
    </>}
    {style === 'cat' && <>
      <path d="M-10 22H10L0 41Z"/>
      <path fill="#f3aa55" d="M-22 -21L-9 -14Q0 -17 9 -14L22 -21L21 5Q20 21 0 23Q-20 21 -21 5Z"/>
      <path d="M-13 3Q-8 -2 -4 3M4 3Q8 -2 13 3M-3 10H3L0 13Z" fill="none"/>
    </>}
    {style === 'custom' && <>
      {theme.pointerTip && <path transform={'translate(0 '+(top+side)+')'} d="M-10 0H10L0 18Z"/>}
      <image href={theme.pointerImage} x={-side/2} y={top} width={side} height={side}
        preserveAspectRatio="xMidYMax meet"/>
    </>}
  </g>
}

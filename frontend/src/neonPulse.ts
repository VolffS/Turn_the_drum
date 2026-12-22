import { turn } from './spin'

export function smooth(x:number) {
  const v = Math.max(0, Math.min(1, x))
  return v*v*(3-2*v)
}

const waveInterval = .32
const waveTravel = 1.85
export const waveSequence = waveTravel + 2 * waveInterval

export function neonPulse(ctx:CanvasRenderingContext2D, seconds:number, waveTime:number, amount:number, event:'win' | 'loss') {
  const power = amount * smooth(seconds/.2)
  ctx.save()
  const win = event === 'win'
  const color = win ? '#52e5ff' : '#ff7180'
  ctx.lineWidth = 3
  for (let i=0; i<3; i++) {
    const v = (waveTime-i*waveInterval)/waveTravel
    if (v <= 0 || v >= 1) continue
    ctx.globalAlpha = power * smooth(v/.09) * (1-smooth(v))
    ctx.strokeStyle = ctx.shadowColor = win && i === 1 ? '#bf85ff' : color
    ctx.shadowBlur = 16
    ctx.beginPath()
    ctx.arc(0,0,294*(win ? .96+.36*smooth(v) : 1.28-.95*v),0,turn)
    ctx.stroke()
  }
  ctx.shadowBlur = 0
  ctx.globalAlpha = power * (1-smooth((seconds-2.6)/1.35))
  for (let i=0; i<4; i++) {
    const a = i*turn/4 + waveTime*(win ? 2 : -2)
    ctx.strokeStyle = win && i%2 ? '#ae85ff' : color
    ctx.beginPath()
    ctx.arc(0,0,294*1.12,a,a+.94)
    ctx.stroke()
  }
  ctx.restore()
}

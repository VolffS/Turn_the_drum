import type { Film } from './filmModel'
import { randomInteger } from './spin'

export type Match = { pair:Film[]; winner?:Film; bye?:boolean }
export type Bracket = { rounds:Match[][]; stage:number; index:number; played:number }

export function stageName(size:number) {
  return size === 1 ? 'Финал' : size === 2 ? 'Полуфинал' : '1/'+size+' финала'
}

export function drawBracket(source:Film[]):Bracket {
  const active = source.filter(f=>f.enabled)
  for (let i=active.length-1;i>0;i--) {
    const j = randomInteger(0,i)
    const temp = active[i]
    active[i] = active[j]
    active[j] = temp
  }
  return bracketFromOrder(active)
}

export function bracketFromOrder(active:Film[]):Bracket {
  const rounds:Match[][] = []
  const size = 2 ** Math.ceil(Math.log2(Math.max(2,active.length)))
  for (let n=size/2;n>=1;n/=2) rounds.push(Array.from({length:n},()=>({pair:[]})))
  // Spread first-round byes across the draw. Later rounds always have pairs.
  let cursor = 0
  const games = active.length - size/2
  for (const [i,match] of rounds[0].entries()) {
    const count = active.length < 2 ? active.length :
      Math.ceil((i+1)*games/rounds[0].length) > Math.ceil(i*games/rounds[0].length) ? 2 : 1
    match.pair = active.slice(cursor,cursor+count)
    cursor += count
    if (count === 1 && rounds.length > 1) {
      match.bye = true
      match.winner = match.pair[0]
    }
  }
  return {rounds,stage:0,index:0,played:0}
}

export function recordWin(draw:Bracket,film:Film):Bracket {
  const {stage,index} = draw
  const rounds = draw.rounds.slice()
  rounds[stage] = rounds[stage].slice()
  rounds[stage][index] = {...rounds[stage][index],winner:film}
  return {...draw,rounds,played:draw.played+1}
}

export function nextMatch(draw:Bracket):Bracket {
  const index = draw.rounds[draw.stage].findIndex(m=>!m.winner)
  if (index >= 0) return {...draw,index}
  const stage = draw.stage+1
  const rounds = draw.rounds.slice()
  const previous = rounds[draw.stage]
  rounds[stage] = rounds[stage].map((_,i)=>({
    pair:[previous[2*i].winner!,previous[2*i+1].winner!],
  }))
  return {...draw,rounds,stage,index:0}
}

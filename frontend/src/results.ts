import type { Film } from './filmModel'
import type { Game, Round } from './history'
import { bracketFromOrder, nextMatch, recordWin } from './tournament'

type Legacy = Omit<Game,'schemaVersion'|'films'|'rounds'> & Round & {
  schemaVersion:1
  id:string
  participants:Film[]
  tournament?: Round['tournament'] & {seeds?:Film[][]}
}
export type HistoryRecord = Game | Legacy
export type Result = Game & { winner:Film; ended:Date }

export const modes = {normal:'Обычный', elimination:'Выбывание', tournament:'Турнир'}

export function completedResults(records:HistoryRecord[]):Result[] {
  const games:Game[] = []
  const legacy = new Map<string,Legacy[]>()
  for (const record of records) {
    if (record.schemaVersion === 2) games.push(record)
    else {
      const group = legacy.get(record.sessionId) ?? []
      group.push(record)
      legacy.set(record.sessionId,group)
    }
  }
  for (const rounds of legacy.values()) {
    rounds.sort((a,b)=>a.round-b.round)
    const first = rounds[0]
    const championId = rounds[rounds.length-1].championId
    if (!championId) continue
    const {sessionId,listId,listName,mode,startedAt,weighted} = first
    games.push({
      schemaVersion:2, sessionId,listId,listName,mode,startedAt,weighted,championId,rounds,
      films:first.tournament?.seeds?.flat() ?? first.participants,
    })
  }
  const results:Result[] = []
  for (const game of games) {
    const winner = game.films.find(f => f.id === game.championId)
    const last = game.rounds[game.rounds.length-1]
    if (winner && last) results.push({...game,winner,ended:new Date(last.completedAt)})
  }
  return results.sort((a,b)=>b.ended.getTime()-a.ended.getTime())
}

export function finalBracket(game:Result) {
  let draw = bracketFromOrder(game.films)
  for (const [i,round] of game.rounds.entries()) {
    const match = draw.rounds[draw.stage][draw.index]
    const winner = match.pair.find(f=>f.id === round.resultId)
    if (!winner) return
    draw = recordWin(draw,winner)
    if (i+1 < game.rounds.length) {
      if (draw.stage === draw.rounds.length-1) return
      draw = nextMatch(draw)
    }
  }
  return draw
}

export function dayKey(date:Date) {
  return date.toLocaleDateString('ru-RU')
}

export function dayLabel(date:Date) {
  const today = new Date()
  if (dayKey(today) === dayKey(date)) return 'Сегодня'
  today.setDate(today.getDate()-1)
  if (dayKey(today) === dayKey(date)) return 'Вчера'
  return date.toLocaleDateString('ru-RU',{day:'numeric',month:'long',year:'numeric'})
}

export function duration(ms:number) {
  if (!ms) return 'Без анимации'
  const minutes = Math.floor(ms/60000)
  const seconds = (ms%60000/1000).toLocaleString('ru-RU',{maximumFractionDigits:2})
  return (minutes ? minutes+' мин ' : '')+seconds+' с'
}

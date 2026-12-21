import type { Mode } from './history'
import { finalBracket, type Result } from './results'
import { stageName } from './tournament'

export type FilmStats = {
  key:string
  filmId:string
  listId:string
  title:string
  list:string
  color:string
  games:number
  wins:number
  rate:number
}

export function statistics(games:Result[]) {
  const counts:Record<Mode,number> = {normal:0,elimination:0,tournament:0}
  const films = new Map<string,FilmStats>()
  let spins = 0
  let elapsed = 0
  for (const game of games) {
    counts[game.mode]++
    spins += game.rounds.length
    for (const round of game.rounds) elapsed += round.durationMs
    // История отсортирована от новых игр к старым. Показываем последнее имя из выборки.
    for (const film of game.films) {
      const key = JSON.stringify([game.listId,film.id])
      let row = films.get(key)
      if (!row) {
        row = {key,filmId:film.id,listId:game.listId,title:film.title,list:game.listName,color:film.color,games:0,wins:0,rate:0}
        films.set(key,row)
      }
      row.games++
      if (film.id === game.winner.id) row.wins++
    }
  }
  const rows = Array.from(films.values())
  let winners = 0
  let best = 0
  for (const row of rows) {
    row.rate = row.wins/row.games
    if (row.wins) winners++
    best = Math.max(best,row.wins)
  }
  return {counts,spins,elapsed,rows,winners,leaders:rows.filter(row=>row.wins === best)}
}

export function filmOutcome(game:Result, id:string) {
  if (game.winner.id === id) return 'Победа'
  if (game.mode === 'normal') return 'Не выбран'
  if (game.mode === 'elimination') {
    const out = game.rounds.find(r=>r.resultType === 'elimination' && r.resultId === id)
    if (out) return (game.films.length-out.round+1)+'-е место'
  } else {
    const draw = finalBracket(game)
    const lost = draw?.rounds.find(stage=>stage.some(match=>
      !match.bye && match.winner && match.winner.id !== id && match.pair.some(f=>f.id === id)))
    if (lost) return stageName(lost.length)
  }
  return 'Участие'
}

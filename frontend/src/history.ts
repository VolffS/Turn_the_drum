import { create } from 'zustand'
import type { Film } from './films'
import { storage } from './storage'
import { bracketFromOrder, nextMatch, recordWin } from './tournament'

export type Mode = 'normal' | 'elimination' | 'tournament'
export type Round = {
  startedAt:string
  completedAt:string
  seconds:number
  durationMs:number
  resultId:string
  resultType:'win'|'elimination'
  round:number
  tournament?: { stage:number; match:number }
}

// Для турнира films хранит порядок посева, для выбывания — исходный состав.
// Состав любого раунда восстанавливается без копирования списка на каждый ход.
export type Game = {
  schemaVersion:2
  sessionId:string
  listId:string
  listName:string
  mode:Mode
  weighted:boolean
  startedAt:string
  films:Film[]
  rounds:Round[]
  championId?:string
}

export type Change = { game:Game; expected:number; discard?:boolean }
export const useHistoryStatus = create(() => ({
  drafts:[] as Game[], pending:0, error:'',
}))

export async function loadDrafts() {
  try {
    const drafts = await storage.getDrafts()
    useHistoryStatus.setState({drafts:drafts.filter(g => !g.championId && g.mode !== 'normal')})
  } catch {
    useHistoryStatus.setState({error:'Не удалось загрузить незавершённые игры.'})
  }
}

export async function saveGame(change: Change) {
  const {game,discard} = change
  useHistoryStatus.setState(s => ({pending:s.pending+1}))
  try {
    await storage.changeGame(change)
    useHistoryStatus.setState(s => {
      const drafts = s.drafts.filter(d => d.sessionId !== game.sessionId)
      if (!discard && !game.championId) drafts.unshift(game)
      return {drafts,error:''}
    })
    return true
  } catch {
    useHistoryStatus.setState({error:discard
      ? 'Не удалось удалить игру. Обновите страницу и проверьте хранилище.'
      : 'Не удалось сохранить игру. Проверьте свободное место и доступ к хранилищу.'})
    return false
  } finally { useHistoryStatus.setState(s => ({pending:s.pending-1})) }
}

export function replay(game:Game) {
  const byId = new Map(game.films.map(f => [f.id,f]))
  const removed:Film[] = []
  let draw = game.mode === 'tournament' ? bracketFromOrder(game.films) : undefined
  for (const round of game.rounds) {
    const film = byId.get(round.resultId)!
    if (draw) draw = nextMatch(recordWin(draw,film))
    else removed.push(film)
  }
  return {draw,removed}
}

import { create } from 'zustand'
import type { Film } from './filmModel'
import { storage } from './storage'
import { checkFilms } from './storage/lists'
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

function resumable(game: Game) {
  try {
    if (game.schemaVersion !== 2 || !['elimination','tournament'].includes(game.mode) ||
        ![game.sessionId,game.listId,game.listName].every(v => typeof v === 'string' && v.trim()) ||
        !Number.isFinite(Date.parse(game.startedAt)) || !Array.isArray(game.rounds)) return false
    checkFilms(game)
    if (!game.films.length || game.films.some(f => !f.enabled) ||
        game.rounds.length >= Math.max(1, game.films.length - 1)) return false
    replay(game)
    return true
  } catch { return false }
}

export async function loadDrafts() {
  try {
    const records = (await storage.getDrafts()).filter(g => !g?.championId && g?.mode !== 'normal')
    const drafts = records.filter(resumable)
    useHistoryStatus.setState({drafts, error:drafts.length === records.length ? '' :
      'Некоторые незавершённые игры повреждены. Их данные сохранены, но продолжить их нельзя.'})
  } catch (error) {
    useHistoryStatus.setState({error:error instanceof Error && error.message === 'База истории занята'
      ? 'Закройте старые вкладки с рулеткой и обновите страницу для загрузки истории.'
      : 'Не удалось загрузить незавершённые игры.'})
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
  for (const [i,round] of game.rounds.entries()) {
    const film = byId.get(round.resultId)
    if (!film || round.round !== i + 1 || !Number.isFinite(round.durationMs) || round.durationMs < 0 ||
        !Number.isFinite(Date.parse(round.completedAt))) throw new Error('Повреждён раунд')
    if (draw) {
      if (round.resultType !== 'win' || !draw.rounds[draw.stage][draw.index].pair.includes(film))
        throw new Error('Повреждена турнирная пара')
      draw = nextMatch(recordWin(draw,film))
    } else {
      if (round.resultType !== 'elimination') throw new Error('Повреждён раунд выбывания')
      byId.delete(film.id)
      removed.push(film)
    }
  }
  return {draw,removed}
}

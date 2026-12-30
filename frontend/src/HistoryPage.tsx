import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Button, Modal, NativeSelect, TextInput } from '@mantine/core'
import { IconChartBar, IconCheck, IconChevronRight, IconHistory, IconSearch, IconTrash, IconTrophy, IconX } from '@tabler/icons-react'
import { useAppearance } from './appearance'
import { searchKey, type Film } from './filmModel'
import { storage } from './storage'
import { completedResults, dayKey, dayLabel, duration, finalBracket, modes, type Result } from './results'
import { stageName } from './tournament'
import s from './HistoryPage.module.css'
import Statistics from './Statistics'
import { filmOutcome, type FilmStats } from './gameStats'

const clock = (date:Date) => date.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})
const closeButtonProps = {'aria-label':'Закрыть'}
const shared = storage.context.mode === 'server'

function Name({film}:{film:Film}) {
  return <span className={s.name}><i style={{background:film.color}}/>{film.title}</span>
}

function Grid({game}:{game:Result}) {
  const draw = useMemo(()=>finalBracket(game),[game])
  if (!draw) return <p role="alert">Не удалось восстановить сетку. Результаты матчей приведены ниже.</p>
  return <div className={s.grid} tabIndex={0} role="region" aria-label="Турнирная сетка">
    {draw.rounds.map((matches,index)=><section key={index}>
      <h3>{stageName(matches.length)}</h3>
      <ol>{matches.map((match,i)=><li key={i}>
        <small>{match.bye ? 'Без соперника' : 'Пара '+(i+1)}</small>
        {match.pair.map(film=><div key={film.id} data-won={film.id === match.winner?.id}>
          <Name film={film}/>
          {film.id === match.winner?.id && <IconCheck size={17} aria-label="Победитель"/>}
        </div>)}
      </li>)}</ol>
    </section>)}
  </div>
}

function Details({game,remove}:{game:Result;remove:()=>void}) {
  const byId = new Map(game.films.map(f=>[f.id,f]))
  const total = game.rounds.reduce((sum,r)=>sum+r.durationMs,0)
  return <>
    <div className={s.champion}>
      <small><IconTrophy size={17}/> Победитель</small>
      <h2>{game.winner.title}</h2>
      <div>{game.listName} · {modes[game.mode]} · {game.ended.toLocaleString('ru-RU')}</div>
    </div>
    <div className={s.summary}>
      <div>Участников<b>{game.films.length}</b></div>
      <div>Вращений<b>{game.rounds.length}</b></div>
      <div>Время вращения<b>{duration(total)}</b></div>
    </div>
    {game.mode === 'tournament' && <Grid game={game}/>}
    <h3>{game.mode === 'elimination' ? 'Порядок выбывания' : game.mode === 'tournament' ? 'Победители матчей' : 'Результат вращения'}</h3>
    <ol className={s.rounds}>
      {game.rounds.map(r=>{
        const film = byId.get(r.resultId)
        return <li key={r.round}>
          <span>{r.round}</span>
          <div>{r.tournament && <small>Этап {r.tournament.stage} · Пара {r.tournament.match}</small>}
            {film && <Name film={film}/>}
            <small>{r.resultType === 'elimination' ? 'Выбыл' : 'Победа'} · {new Date(r.completedAt).toLocaleTimeString('ru-RU')}</small>
          </div>
          <div>{duration(r.durationMs)}<small>Задано · {r.seconds} с</small></div>
        </li>
      })}
    </ol>
    <details className={s.players}>
      <summary>Исходный состав · {game.weighted ? 'С учётом весов' : 'Равные шансы'}</summary>
      <ul>{game.films.map(f=><li key={f.id}>
        <Name film={f}/><small>Вес · {f.weight.toLocaleString('ru-RU',{maximumSignificantDigits:15})}</small>
      </li>)}</ul>
    </details>
    <Button color="red" variant="subtle" leftSection={<IconTrash size={16}/>} onClick={remove}>Удалить игру</Button>
  </>
}

function FilmHistory({film,games,open}:{film:FilmStats;games:Result[];open:(game:Result)=>void}) {
  const [limit,setLimit] = useState(30)
  const matches = useMemo(()=>games.filter(game=>game.listId === film.listId &&
    game.films.some(f=>f.id === film.filmId)),[games,film])
  const visible = useMemo(()=>matches.slice(0,limit).map(game=>({
    game, outcome:filmOutcome(game,film.filmId),
  })),[matches,limit,film.filmId])
  return <>
    <div className={s.champion}>
      <small>{film.list}</small>
      <h2>{film.title}</h2>
      <dl className={s.personal}>
        <div><dt>Участия</dt><dd>{film.games}</dd></div>
        <div><dt>Победы</dt><dd>{film.wins}</dd></div>
        <div><dt>Доля побед</dt><dd>{film.rate.toLocaleString('ru',{style:'percent',maximumFractionDigits:1})}</dd></div>
      </dl>
    </div>
    {visible.map(({game,outcome},i)=>{
      const won = game.winner.id === film.filmId
      return <div key={game.sessionId}>
        {(!i || dayKey(visible[i-1].game.ended) !== dayKey(game.ended)) && <h3>{dayLabel(game.ended)}</h3>}
        <button className={s.appearance} data-won={won} onClick={()=>open(game)}>
          <span>{modes[game.mode]}<small>Участников · {game.films.length}</small></span>
          <b>{won && <IconTrophy size={17} aria-hidden/>}{outcome}</b>
          <time dateTime={game.ended.toISOString()}>{clock(game.ended)}</time>
          <IconChevronRight size={16} aria-hidden/>
        </button>
      </div>
    })}
    {limit < matches.length && <Button fullWidth mt="sm" variant="light" onClick={()=>setLimit(n=>n+30)}>Показать ещё</Button>}
  </>
}

export default function HistoryPage() {
  const [stats,setStats] = useState(true)
  const [hideWinners,setHideWinners] = useState(false)
  const accent = useAppearance(state=>state.theme.accent)
  const style = {'--history-accent':accent} as CSSProperties
  const [games,setGames] = useState<Result[]>()
  const [error,setError] = useState('')
  const [reload,setReload] = useState(0)
  const [query,setQuery] = useState('')
  const [list,setList] = useState('')
  const [mode,setMode] = useState('')
  const [period,setPeriod] = useState('')
  const [limit,setLimit] = useState(40)
  const [selected,select] = useState<Result>()
  const [film,setFilm] = useState<FilmStats>()
  const previous = useRef<HTMLElement | null>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if (film && selected) {
      backButton.current?.focus()
      backButton.current?.scrollIntoView({block:'center'})
    }
  },[film,selected])
  function backToFilm() {
    select(undefined)
    requestAnimationFrame(()=>previous.current?.focus())
  }
  const [removing,setRemoving] = useState<Result[] | null>(null)
  const [busy,setBusy] = useState(false)
  const [deleteError,setDeleteError] = useState('')
  useEffect(()=>{
    let active = true
    setError('')
    setGames(undefined)
    storage.getHistory().then(completedResults).then(items=>{
      if (active) setGames(items)
    }).catch(()=>{if (active) setError('Не удалось загрузить историю. Проверьте доступ к хранилищу.')})
    return ()=>{ active = false }
  },[reload])

  const lists = useMemo(()=>{
    const names = new Map<string,string>()
    for (const game of games ?? []) if (!names.has(game.listId)) names.set(game.listId,game.listName)
    return Array.from(names,([value,label])=>({value,label}))
  },[games])
  const scoped = useMemo(()=>{
    const start = new Date()
    start.setHours(0,0,0,0)
    if (period) start.setDate(start.getDate()-Number(period)+1)
    return (games ?? []).filter(g=>(!list || g.listId === list) && (!mode || g.mode === mode) &&
      (!period || g.ended >= start))
  },[games,list,mode,period])
  // Cache by title, not film ID: past games can contain earlier names.
  const titles = useMemo(()=>{
    const keys = new Map<string,string>()
    if (!stats) for (const game of scoped) for (const film of game.films) {
      if (!keys.has(film.title)) keys.set(film.title,searchKey(film.title))
    }
    return keys
  },[scoped,stats])
  const filtered = useMemo(()=>{
    const key = searchKey(query)
    if (stats || !key) return scoped
    return scoped.filter(g=>g.films.some(f=>titles.get(f.title)?.includes(key)))
  },[scoped,query,stats,titles])
  const groups = new Map<string,Result[]>()
  for (const game of stats ? [] : filtered.slice(0,limit)) {
    const key = dayKey(game.ended)
    const rows = groups.get(key) ?? []
    rows.push(game)
    groups.set(key,rows)
  }
  function reset() {
    setHideWinners(false)
    setQuery(''); setList(''); setMode(''); setPeriod(''); setLimit(40)
  }
  async function remove() {
    if (!removing || busy) return
    setBusy(true)
    setDeleteError('')
    try {
      await storage.removeHistory(removing.map(g=>g.sessionId))
      if (list && !games?.some(g=>g.listId===list && !removing.includes(g))) setList('')
    } catch {
      setDeleteError('Не удалось завершить удаление. Проверьте обновлённый список игр.')
    } finally {
      setBusy(false)
      setRemoving(null)
      select(undefined)
      setFilm(undefined)
      setReload(n=>n+1)
    }
  }

  return <>
    <div style={style} className={s.body+' '+s.page}>
      <div className={s.tabs} role="group" aria-label="Раздел результатов">
        <button aria-pressed={stats} onClick={()=>setStats(true)}><IconChartBar size={18} aria-hidden/>Статистика</button>
        <button aria-pressed={!stats} onClick={()=>setStats(false)}><IconHistory size={18} aria-hidden/>История</button>
      </div>
      <div className={s.filters} onChange={()=>setLimit(40)}>
        <TextInput value={query} aria-label={stats ? 'Поиск по участникам' : 'Поиск по названию'}
          placeholder={stats ? 'Поиск по участникам' : 'Поиск по всем участникам игры'}
          onChange={e=>setQuery(e.currentTarget.value)} leftSection={<IconSearch size={17}/>}
          rightSection={query && <button aria-label="Очистить поиск" onClick={()=>setQuery('')}><IconX size={16}/></button>}/>
        <NativeSelect aria-label="Список участников" value={list} onChange={e=>setList(e.currentTarget.value)}
          data={[{value:'',label:'Все списки'},...lists]}/>
        <NativeSelect aria-label="Игровой режим" value={mode} onChange={e=>setMode(e.currentTarget.value)}
          data={[{value:'',label:'Все режимы'},...Object.entries(modes).map(([value,label])=>({value,label}))]}/>
        <NativeSelect aria-label="Период" value={period} onChange={e=>setPeriod(e.currentTarget.value)}
          data={[{value:'',label:'За всё время'},{value:'1',label:'Сегодня'},{value:'7',label:'За 7 дней'},{value:'30',label:'За 30 дней'}]}/>
      </div>
      {deleteError && <p role="alert">{deleteError}</p>}
      {error ? <div role="alert" className={s.empty}>{error}<Button onClick={()=>setReload(n=>n+1)}>Повторить</Button></div>
        : !games ? <p role="status">Загружаем историю…</p> : <>
        <div className={s.tools}>
          <span role="status">Игр · {filtered.length}　{shared ? 'Общий сервер' : 'Этот браузер'}</span>
          {query || list || mode || period || (stats && hideWinners) ? <button onClick={reset}>Сбросить фильтры</button>
            : !stats && games.length > 0 && <button className={s.danger} onClick={()=>setRemoving(games)}>Очистить историю</button>}
        </div>
        {!filtered.length && <div className={s.empty}><IconHistory size={36}/>
          {games.length ? 'По этим условиям игр не найдено' : stats ? 'Статистика появится после первой завершённой игры' : 'Здесь появятся результаты завершённых игр'}
        </div>}
        {stats && filtered.length > 0 && <Statistics games={scoped} query={query} hideWinners={hideWinners} onHide={setHideWinners} onFilm={setFilm}/>}
        {!stats && Array.from(groups,([key,rows])=><section key={key} className={s.day}>
          <h3>{dayLabel(rows[0].ended)}</h3>
          {rows.map(game=><button key={game.sessionId} className={s.entry} onClick={()=>select(game)}>
            <span className={s.trophy}><IconTrophy size={21}/></span>
            <span><b>{game.winner.title}</b><small>{game.listName}</small></span>
            <span className={s.mode}>{modes[game.mode]}</span>
            <span className={s.count}>Участников · {game.films.length}</span>
            <time dateTime={game.ended.toISOString()}>{clock(game.ended)}</time><IconChevronRight size={17}/>
          </button>)}
        </section>)}
        {!stats && filtered.length > limit && <Button fullWidth variant="light" onClick={()=>setLimit(n=>n+40)}>Показать ещё</Button>}
      </>}
    </div>
    {(film || selected) && <Modal opened centered size={selected ? 'min(1080px, 96vw)' : 'min(640px, 96vw)'}
      title={selected ? 'Подробности игры' : 'Статистика участника'}
      onClose={()=>{if (film && selected) backToFilm(); else {select(undefined);setFilm(undefined)}}}
      closeButtonProps={{'aria-label':film && selected ? 'Вернуться к статистике участника' : 'Закрыть'}}
      classNames={{content:s.surface,header:s.header}}>
      <div className={s.body} style={style}>
        {film && <div hidden={!!selected}>
          <FilmHistory film={film} games={scoped} open={game=>{
            previous.current = document.activeElement as HTMLElement
            select(game)
          }}/>
        </div>}
        {selected && <>
          {film && <Button variant="subtle" mb="sm" ref={backButton} onClick={backToFilm}>← К статистике участника</Button>}
          <Details game={selected} remove={()=>setRemoving([selected])}/>
        </>}
      </div>
    </Modal>}
    {removing && <Modal opened centered title={selected ? 'Удалить игру?' : 'Очистить историю?'}
      onClose={()=>{if (!busy) setRemoving(null)}} withCloseButton={!busy} closeButtonProps={closeButtonProps}>
      <p>{selected ? 'Победитель — «'+selected.winner.title+'». Все раунды этой игры будут удалены.'
        : 'Будут удалены все завершённые игры ('+removing.length+'). Незавершённые игры сохранятся.'}</p>
      <p>{shared ? 'Изменение коснётся всех пользователей общего сервера.' : 'Изменение коснётся только этого браузера.'} Отменить удаление нельзя.</p>
      <div className={s.confirm}><Button data-autofocus variant="default" disabled={busy} onClick={()=>setRemoving(null)}>Отмена</Button>
        <Button color="red" loading={busy} onClick={()=>void remove()}>Удалить</Button></div>
    </Modal>}
  </>
}

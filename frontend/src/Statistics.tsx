import { useMemo, useState } from 'react'
import { Switch } from '@mantine/core'
import { IconArrowDown, IconArrowUp, IconArrowsSort, IconChevronRight, IconTrophy } from '@tabler/icons-react'
import { searchKey } from './filmModel'
import type { Mode } from './history'
import { modes, type Result } from './results'
import { statistics, type FilmStats } from './gameStats'
import s from './Statistics.module.css'

const labels = {
  title:'Название', games:'Участия', wins:'Победы', rate:'Доля побед',
}
type Column = keyof typeof labels
const percent = new Intl.NumberFormat('ru',{style:'percent',maximumFractionDigits:1})
const number = new Intl.NumberFormat('ru',{maximumFractionDigits:2})
const modeKeys = Object.keys(modes) as Mode[]

function time(ms:number) {
  const total = Math.round(ms/1000)
  const hours = Math.floor(total/3600)
  const min = Math.floor(total/60)%60
  return (hours ? hours+' ч ' : '')+(min || hours ? min+' мин ' : '')+(total%60)+' с'
}

function FilmName({film}:{film:FilmStats}) {
  return <span className={s.film}>
    <i style={{background:film.color}}/>
    <span>{film.title}<small>{film.list}</small></span>
  </span>
}

type Filters = {query:string;hideWinners:boolean;onHide:(checked:boolean)=>void;onFilm:(film:FilmStats)=>void}

function Ranking({rows,query,hideWinners,onHide,onFilm}:Filters & {rows:FilmStats[]}) {
  const [sorting,setSorting] = useState<Record<string,{key:Column;asc:boolean}>>({})
  const view = hideWinners ? 'withoutWins' : 'all'
  const sort = sorting[view] ?? {key:hideWinners ? 'games' : 'wins',asc:false}
  const [limit,setLimit] = useState(30)
  const columns:Column[] = ['title','games','wins','rate']
  const ordered = useMemo(()=>{
    const key = searchKey(query)
    return rows.filter(r=>(!hideWinners || r.wins === 0) && (!key || searchKey(r.title).includes(key))).sort((a,b)=>{
      const x = a[sort.key], y = b[sort.key]
      const diff = typeof x === 'string' ? x.localeCompare(String(y),'ru') : Number(x)-Number(y)
      return diff*(sort.asc ? 1 : -1) || b.wins-a.wins || a.title.localeCompare(b.title,'ru')
    })
  },[rows,query,sort.key,sort.asc,hideWinners])
  function order(key:Column) {
    setSorting({...sorting,[view]:{key,asc:key === sort.key ? !sort.asc : key === 'title'}})
    setLimit(30)
  }
  return <section>
    <div className={s.heading}>
      <h3>Участники <small role="status">{ordered.length} из {rows.length}</small></h3>
      <Switch label="Скрыть победителей" checked={hideWinners} color="var(--history-accent)"
        onChange={event=>onHide(event.currentTarget.checked)}/>
    </div>
    {!ordered.length ? <p role="status">{hideWinners ? 'В этой выборке нет участников без побед.' : 'По этому запросу никто не найден.'}</p> : <>
      <div className={s.scroll} role="region" aria-label="Статистика участников" tabIndex={0}>
        <table aria-label="Результаты по участникам">
          <thead><tr>{columns.map(key=>{
            const active = sort.key === key
            const Arrow = !active ? IconArrowsSort : sort.asc ? IconArrowUp : IconArrowDown
            return <th scope="col" key={key} aria-sort={active ? sort.asc ? 'ascending' : 'descending' : undefined}>
              <button onClick={()=>order(key)}>{labels[key]}<Arrow size={14} aria-hidden/></button>
            </th>
          })}</tr></thead>
          <tbody>{ordered.slice(0,limit).map(row=><tr key={row.key} onClick={event=>{
            if (!(event.target as Element).closest('button')) event.currentTarget.querySelector('button')?.click()
          }}>
            <th scope="row"><button className={s.open} aria-haspopup="dialog" onClick={()=>onFilm(row)}>
              <FilmName film={row}/><IconChevronRight size={16} aria-hidden/>
            </button></th>
            <td>{row.games}</td><td className={s.wins}>{row.wins}</td>
            <td><span className={s.rate}>{percent.format(row.rate)}
              <i aria-hidden style={{width:row.rate*100+'%'}}/></span></td>
          </tr>)}</tbody>
        </table>
      </div>
      {ordered.length > limit && <button className={s.more} onClick={()=>setLimit(n=>n+30)}>Показать ещё</button>}
    </>}
    <details className={s.explain}>
      <summary>Как считаются показатели</summary>
      <p>Каждый участник учитывается один раз за игру. Доля побед — число итоговых побед, делённое на число участий. Одноимённые участники в разных списках учитываются отдельно.</p>
      <p>Учитываются победы в завершённых играх выбранного режима за выбранный период. В турнире победу получает только чемпион. Переключатель «Скрыть победителей» оставляет в таблице участников без побед.</p>
    </details>
  </section>
}

export default function Statistics({games,...filters}:Filters & {games:Result[]}) {
  const stats = useMemo(()=>statistics(games),[games])
  const {counts,leaders} = stats
  const metrics = [
    ['Завершённые игры',number.format(games.length)],
    ['Вращения',number.format(stats.spins)],
    ['Время вращения',time(stats.elapsed)],
    ['Разных победителей',number.format(stats.winners)],
  ]
  return <div className={s.stats}>
    <dl className={s.metrics}>
      {metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className={s.summary}>
      <section>
        <h3><IconTrophy size={18} aria-hidden/>{leaders.length === 1 ? 'Лидер по победам' : 'Лидеры по победам'}</h3>
        <div className={s.leaders} tabIndex={leaders.length > 3 ? 0 : undefined}>
          {leaders.map(row=><button className={s.open} key={row.key} aria-haspopup="dialog" onClick={()=>filters.onFilm(row)}>
            <FilmName film={row}/><b>{row.wins} из {row.games}</b><IconChevronRight size={16} aria-hidden/>
          </button>)}
        </div>
      </section>
      <section>
        <h3>Игры по режимам</h3>
        {modeKeys.map(key=><div className={s.mode} key={key}>
          <span>{modes[key]}</span>
          <div aria-hidden><i style={{width:counts[key]/games.length*100+'%'}}/></div>
          <b>{counts[key]}</b><span>{percent.format(counts[key]/games.length)}</span>
        </div>)}
      </section>
    </div>
    <Ranking rows={stats.rows} {...filters}/>
  </div>
}

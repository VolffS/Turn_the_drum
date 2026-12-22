import React from 'react'
import { IconCheck } from '@tabler/icons-react'
import { stageName, type Bracket } from './tournament'
import { useAppearance } from './appearance'
import s from './App.module.css'

export default React.memo(function BracketView({draw}:{draw:Bracket}) {
  const {rounds,stage,index} = draw
  const { winEffect, effectLevel } = useAppearance(state=>state.theme)
  const result = rounds[stage][index].winner
  const next = rounds[stage+1]
  const effects = winEffect && effectLevel !== 'off'
  const current = React.useRef<HTMLLIElement>(null)
  React.useEffect(()=>{
    const item = current.current
    const list = item?.closest('section')
    if (item && list) list.scrollTop += item.getBoundingClientRect().top-list.getBoundingClientRect().top-44
  },[stage,index])
  if (!rounds[0][0].pair.length) return <small>Добавьте участников в список</small>
  return <section className={s.bracket} aria-label="Матчи турнира" data-effects={effects ? effectLevel : undefined}>
    {rounds.map((matches,r)=><div key={r}>
      <h3>{stageName(matches.length)}</h3>
      <ol>
        {matches.map((match,i)=>{
          const active = r===stage && i===index
          const slots = r ? rounds[r-1].slice(2*i,2*i+2).map(m=>m.winner) : match.pair
          return <li key={i} ref={active ? current : undefined} aria-current={active ? 'step' : undefined}>
            <small>{match.bye ? 'Без соперника' : active && !match.winner ? 'Сейчас' : 'Пара '+(i+1)}</small>
            {slots.map((film,j)=><div key={j} className={s.seed} data-won={!!film && film.id===match.winner?.id}
              data-advanced={r===stage+1 && 2*i+j===index && !!result || undefined}>
              <i style={{background:film?.color}}/>
              <span title={film?.title}>{film?.title ?? 'Победитель пары '+(2*i+j+1)}</span>
              {film && film.id===match.winner?.id && <IconCheck size={16} aria-label="Победитель"/>}
            </div>)}
            {active && result && !match.bye && <small>{next
              ? '→ '+stageName(next.length)+(next.length > 1 ? ' · Пара '+(Math.floor(index/2)+1) : '')
              : 'Победитель турнира'}</small>}
          </li>
        })}
      </ol>
    </div>)}
  </section>
})

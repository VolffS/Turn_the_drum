import React from 'react'
import { create } from 'zustand'
import { Button, Tooltip } from '@mantine/core'
import {
  IconList, IconChartBar, IconSettings, IconMovie,
  IconPlayerPlayFilled, IconClock, IconVolume, IconChevronRight, IconChevronLeft,
  IconWheel, IconPhoto, IconSparkles, IconDice5
} from '@tabler/icons-react'
import s from './App.module.css'

import FilmList from './FilmList'
import { distribution, useFilms } from './films'

import WheelCanvas from './WheelCanvas'

const useUI = create(() => ({ wheel: false, folded: false, symbol: 0 }))
const symbols = [IconMovie, IconSparkles, IconDice5, IconPhoto]

function Navigation() {
  const { wheel } = useUI()
  return <nav className={s.rail} aria-label="Разделы">
    <div className={s.brand}><IconPlayerPlayFilled size={21}/></div>
    {[{label:'Фильмы', Icon:IconList}, {label:'Колесо', Icon:IconWheel}].map(({label,Icon},i) =>
      <Tooltip key={label} label={label} position="right">
        <button aria-label={label} aria-pressed={wheel === !!i}
          onClick={() => useUI.setState({wheel: !!i})}><Icon /></button>
      </Tooltip>)}
    <button disabled aria-label="Статистика"><IconChartBar/></button>
    <button disabled aria-label="Настройки"><IconSettings/></button>
  </nav>
}

function Participants() {
  const { films, weighted } = useFilms()
  const { active, chance } = distribution(films, weighted)
  const folded = useUI(state => state.folded)
  return <aside className={s.list}>
    <div className={s.heading}>{!folded && <>Участники <small>{active.length}</small></>}
      <button onClick={()=>useUI.setState({folded:!folded})} aria-expanded={!folded} aria-controls="participants"
        aria-label={folded?'Показать участников':'Свернуть участников'}>
        {folded?<IconChevronRight size={19}/>:<IconChevronLeft size={19}/>}
      </button>
    </div>
    <div id="participants" hidden={folded}>
      {active.length > 0 && <p className={s.rule}>{weighted ? 'С учётом весов' : 'Равные шансы'}</p>}
      <ol className={s.participantRows}>{active.map((film,index) => <li key={film.id} className={s.row}
        style={{background:'linear-gradient(95deg,#20232b 55%,'+film.color+'38)'}}>
        <small className={s.number}>{index+1}</small><i style={{background:film.color}}/><div className={s.title} title={film.title}>{film.title}</div>
        <span className={s.weight} title={'Вес · '+film.weight}>{String(film.weight).replace('.', ',')}</span>
        <b>{chance(film)}</b>
      </li>)}</ol>{!active.length && <small>{films.length ? 'Все фильмы временно исключены' : 'Добавьте фильмы в список'}</small>}
      <button className={s.edit} onClick={()=>useUI.setState({wheel:false})}>
        <IconList size={18}/>К списку фильмов</button>
    </div>
  </aside>
}


function Wheel() {
  const { films, weighted } = useFilms()
  const first = films.find(f => f.enabled)
  const Symbol = symbols[useUI(state=>state.symbol)]
  return <section className={s.stage}>
    <strong title={first?.title}>{first?.title ?? (films.length ? "Нет активных фильмов" : "Добавьте фильмы")}</strong>
    <div className={s.disc}>
      <WheelCanvas films={films} weighted={weighted}/>
      <svg viewBox="-320 -320 640 640" aria-hidden="true">
        <circle r="309" fill="none" stroke="#424959" strokeWidth="2"/>
        <circle r="294" fill="none" stroke="#cdd5e8" strokeWidth="1.5"/>
        <circle r="302" fill="none" stroke="#aab4ca" strokeWidth="4" strokeDasharray="2 13.813"/>
        <circle r="61" fill="#121522" stroke="#fff" strokeWidth="3"/>
        <circle r="52" fill="#202536" stroke="#424a60"/>
        <path d="M-19 -309 Q-22 -325 0 -325 Q22 -325 19 -309 L0 -266Z"
          fill="white" stroke="#161c2e" strokeWidth="3" strokeLinejoin="round"/>
        <circle cy="-308" r="6" fill="#397cea"/>
      </svg>
      <Symbol size="9%" stroke={1.6}/>
    </div>
  </section>
}

function Controls() {
  const active = useUI(state=>state.symbol)
  return <aside className={s.controls}>
    <div className={s.heading}>Управление<IconVolume size={20}/></div>
    <Button fullWidth size="lg" disabled leftSection={<IconPlayerPlayFilled size={18}/>}>Крутить</Button>
    <div className={s.duration}><IconClock size={18}/>Длительность <b>20 с</b></div>
    <div className={s.label}>Режим</div>
    <div className={s.modes}><b>Обычный</b><span>Выбывание</span><span>Турнир</span></div>
    <div className={s.label}>Разделение секторов <span>Выкл.</span></div>
    <div className={s.track}/>
    <div className={s.label}>В центре колеса</div>
    <div className={s.symbols}>{symbols.map((Icon,i)=>
      <button key={i} aria-label={['Кино','Искры','Кубик','Пейзаж'][i]} aria-pressed={active===i}
        onClick={()=>useUI.setState({symbol:i})}><Icon size={23}/></button>)}</div>
  </aside>
}

export default function App() {
  const warning = useFilms(state => state.warning)
  const {wheel,folded} = useUI()
  return <div className={s.app}>
    <Navigation/>
    <main>
      <header><h1>{wheel?'Колесо':'Список фильмов'}</h1></header>{warning && <p role="alert">{warning}</p>}
      {wheel ? <div className={s.workspace} data-folded={folded}>
        <Participants/><Wheel/><Controls/>
      </div> : <FilmList/>}
    </main>
  </div>
}



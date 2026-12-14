import React from 'react'
import { create } from 'zustand'
import { Button, TextInput, Tooltip } from '@mantine/core'
import {
  IconList, IconChartBar, IconSettings, IconMovie, IconPlus, IconSearch,
  IconPlayerPlayFilled, IconClock, IconVolume, IconChevronRight, IconChevronLeft,
  IconDots, IconTrash, IconWheel, IconPhoto, IconSparkles, IconDice5
} from '@tabler/icons-react'
import s from './App.module.css'

const films = [
  ['Интерстеллар', '#477de4'], ['Дюна', '#8561d5'],
  ['Начало', '#cf5381'], ['Марсианин', '#e67443'],
  ['Остров собак', '#209b87'], ['Матрица', '#349abe'],
]
const useUI = create(() => ({ wheel: true, folded: false, symbol: 0 }))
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

function FilmList() {
  return <section className={s.library}>
    <div className={s.tools}>
      <TextInput disabled placeholder="Название фильма" aria-label="Название фильма" size="md"/>
      <Button disabled leftSection={<IconPlus size={19}/>} size="md">Добавить фильм</Button>
      <TextInput disabled leftSection={<IconSearch size={18}/>} placeholder="Поиск по списку" aria-label="Поиск" size="md"/>
    </div>
    {films.map(([title,color],i) => <div className={s.row} key={title}>
      <small>0{i+1}</small><i style={{background:color}}/>{title}
      <span>Вес · 1</span><IconTrash size={18}/><IconDots size={20}/>
    </div>)}
  </section>
}

function Participants() {
  const folded = useUI(state => state.folded)
  return <aside className={s.list}>
    <div className={s.heading}>{!folded && <>Участники <small>{films.length}</small></>}
      <button onClick={()=>useUI.setState({folded:!folded})} aria-expanded={!folded}
        aria-label={folded?'Показать участников':'Свернуть участников'}>
        {folded?<IconChevronRight size={19}/>:<IconChevronLeft size={19}/>}
      </button>
    </div>
    {!folded && <>
      {films.map(([title,color]) => <div key={title} className={s.row}
        style={{background:'linear-gradient(95deg,#20232b 55%,'+color+'38)'}}>
        <i style={{background:color}}/>{title}<span>1</span><b>16,7%</b>
      </div>)}
      <button className={s.edit} onClick={()=>useUI.setState({wheel:false})}>
        <IconList size={18}/>К списку фильмов</button>
    </>}
  </aside>
}

// Статичный макет для шести демонстрационных фильмов.
function Preview() {
  const Symbol = symbols[useUI(state=>state.symbol)]
  return <section className={s.stage}>
    <strong>{films[0][0]}</strong>
    <div className={s.disc}>
      <svg viewBox="-320 -320 640 640" role="img" aria-label="Предпросмотр колеса">
        <circle r="309" fill="#222733" stroke="#424959" strokeWidth="2"/>
        <circle r="302" fill="none" stroke="#aab4ca" strokeWidth="4" strokeDasharray="2 13.813"/>
        {films.map(([title,color],i) => <g key={title} transform={'rotate('+i*60+')'}>
          <path d="M0 0 L-147 -254.612 A294 294 0 0 1 147 -254.612 Z"
            fill={color} stroke="#ffffffbf" strokeWidth="1.6"/>
          <text y="-181" fill="white" textAnchor="middle" fontSize="18" fontWeight="800"
            transform={i>1 && i<5?'rotate(180 0 -187)':undefined}>{title}</text>
        </g>)}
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
  const {wheel,folded} = useUI()
  return <div className={s.app}>
    <Navigation/>
    <main>
      <header><h1>{wheel?'Колесо':'Список фильмов'}</h1><small>Демо</small></header>
      {wheel ? <div className={s.workspace} data-folded={folded}>
        <Participants/><Preview/><Controls/>
      </div> : <FilmList/>}
    </main>
  </div>
}

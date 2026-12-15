import React from 'react'
import { create } from 'zustand'
import { Button, Tooltip } from '@mantine/core'
import {
  IconList, IconChartBar, IconSettings,
  IconPlayerPlayFilled, IconClock, IconVolume, IconVolumeOff, IconChevronDown, IconChevronUp,
  IconWheel, IconChevronRight
} from '@tabler/icons-react'
import s from './App.module.css'

import FilmList from './FilmList'
import { distribution, useFilms } from './films'

import WheelCanvas from './WheelCanvas'
import { useSpin, type Spin } from './useSpin'

import SettingsPage, { CenterPicker, CenterPreview, icons } from './SettingsPage'
import { themeStyle, useAppearance } from './appearance'
import { changeSound, enableAudio, useSound, useSoundWarning } from './wheelAudio'
import { useTrack } from './audioLibrary'

const useUI = create(() => ({ wheel: false, folded: false, settings: false, quickStart: false }))

function Navigation({ locked = false }: { locked?: boolean }) {
  const { wheel, settings } = useUI()
  return <nav className={s.rail} aria-label="Разделы">
    <button className={s.brand} disabled={locked} aria-label="Открыть и запустить рулетку"
      title="Открыть и запустить рулетку" onClick={() => {
        enableAudio()
        useUI.setState({ wheel:true, settings:false, quickStart:true })
        window.scrollTo({ top:0, behavior:'instant' })
      }}><IconPlayerPlayFilled size={21}/></button>
    {[{label:'Фильмы', Icon:IconList}, {label:'Колесо', Icon:IconWheel}].map(({label,Icon},i) =>
      <Tooltip key={label} label={label} position="right">
        <button disabled={locked && i === 0} aria-label={label} aria-pressed={!settings && wheel === !!i}
          onClick={() => useUI.setState({wheel: !!i, settings:false})}><Icon /></button>
      </Tooltip>)}
    <button disabled aria-label="Статистика"><IconChartBar/></button>
    <button disabled={locked} aria-label="Настройки" title="Настройки" aria-pressed={settings}
      onClick={() => useUI.setState({settings:true})}><IconSettings/></button>
  </nav>
}

const Participants = React.memo(function Participants({ locked }: { locked: boolean }) {
  const { films, weighted } = useFilms()
  const { active, chance } = distribution(films, weighted)
  const folded = useUI(state => state.folded)
  const chances = useAppearance(state => state.theme.chances)
  return <aside className={s.list}>
    <button className={s.toggleList} onClick={()=>useUI.setState({folded:!folded})}
      aria-expanded={!folded} aria-controls="participants">
      Участники <small>{active.length}</small>
      {folded?<IconChevronDown aria-hidden size={19}/>:<IconChevronUp aria-hidden size={19}/>}
    </button>
    <div id="participants" hidden={folded}>
      {chances && active.length > 0 && <p className={s.rule}>{weighted ? 'С учётом весов' : 'Равные шансы'}</p>}
      <ol className={s.participantRows}>{active.map((film,index) => <li key={film.id} className={s.row}
        style={{background:'linear-gradient(95deg,#20232b 55%,'+film.color+'38)'}}>
        <small className={s.number}>{index+1}</small><i style={{background:film.color}}/><div className={s.title} title={film.title}>{film.title}</div>
        {chances && <span className={s.weight} title={'Вес · '+film.weight}>{String(film.weight).replace('.', ',')}</span>}
        {chances && <b>{chance(film)}</b>}
      </li>)}</ol>{!active.length && <small>{films.length ? 'Все фильмы временно исключены' : 'Добавьте фильмы в список'}</small>}
      <button disabled={locked} className={s.edit} onClick={()=>useUI.setState({wheel:false})}>
        <IconList size={18}/>К списку фильмов</button>
    </div>
  </aside>
})

function Winner({ spin }: { spin: Spin }) {
  const chances = useAppearance(state => state.theme.chances)
  const { winner, sectors, options, start, confirm } = spin
  if (!winner) return null
  return <section className={s.winner} aria-label="Результат вращения">
    <div role="status" aria-atomic="true">
      <div className={s.caption}>Победитель{chances && ' · ' + winner.chance}</div>
      <h2 title={winner.film.title}>{winner.film.title}</h2>
    </div>
    <div className={s.actions}>
      <button onClick={confirm}>Подтвердить</button>
      {sectors.length > 1 && <>
        <button disabled={!!options.error} onClick={() => start()}>Ещё раз</button>
        <button disabled={!!options.error} onClick={() => start(true)}>Исключить и повторить</button>
      </>}
    </div>
  </section>
}

function Wheel({ spin }: { spin: Spin }) {
  const films = useFilms(state => state.films)
  const first = spin.pointed?.film
  const showingResult = spin.winner && !spin.confirmed
  return <section className={s.stage}>
    <strong title={first?.title}>{first?.title ?? (films.length ? "Нет активных фильмов" : "Добавьте фильмы")}</strong>
    <div className={s.disc}>
      <div className={s.rotor}>
        <WheelCanvas canvasRef={spin.canvasRef} sectors={spin.sectors} running={spin.running} settled={spin.settled}/>
      </div>
      {showingResult && <Winner spin={spin}/>}
      <svg viewBox="-320 -320 640 640" aria-hidden="true">
        {!showingResult && <>
          <circle r="61" fill="#121522" stroke="#fff" strokeWidth="3"/>
          <circle r="52" fill="#202536" stroke="#424a60"/>
        </>}
        <path d="M-19 -309 Q-22 -325 0 -325 Q22 -325 19 -309 L0 -266Z"
          fill="white" stroke="#161c2e" strokeWidth="3" strokeLinejoin="round"/>
        <circle cy="-308" r="6" fill="var(--accent)"/>
      </svg>
      {!showingResult && <div className={s.hub}><CenterPreview/></div>}
    </div>
  </section>
}

function Timing({ spin }: { spin: Spin }) {
  const { settings, change, error } = spin.options
  const { random, fixed } = settings
  function field(key: 'fixed' | 'min' | 'max', label: string) {
    return <label>{label}
      <input type="number" min={1} max={120} step={1} value={settings[key]}
        aria-invalid={!!error} aria-describedby={error ? 'timing-error' : undefined}
        onChange={event => change({ [key]: event.target.value })}/>
      с
    </label>
  }
  return <fieldset className={s.timing} disabled={spin.running} aria-label="Длительность">
    <div className={s.choices}>
      <button aria-pressed={!random} onClick={() => change({random:false})}>Фиксированная</button>
      <button aria-pressed={random} onClick={() => change({random:true})}>Случайная</button>
    </div>
    <div className={s.fields}>
      {random ? <>{field('min','От')}{field('max','До')}</> : field('fixed','Время')}
    </div>
    {!random && <div className={s.choices}>
      {[5,10,15,30,60].map(n => <button key={n} aria-pressed={Number(fixed) === n}
        onClick={() => change({fixed:String(n)})}>{n} с</button>)}
    </div>}
  </fieldset>
}

function Section({ title, icon, value, children }: React.PropsWithChildren<{
  title: string; icon: React.ReactNode; value?: string
}>) {
  return <details className={s.section}>
    <summary>
      {icon}{title}
      {value && <span>{value}</span>}
      <IconChevronRight className={s.chevron} size={18} aria-hidden/>
    </summary>
    <div>{children}</div>
  </details>
}

function Controls({ spin }: { spin: Spin }) {
  const muted = useSound(state => state.muted)
  const audioWarning = [useTrack(state => state.warning), useSoundWarning()].filter(Boolean).join(' ')
  const muteLabel = muted ? 'Включить звук' : 'Выключить звук'
  const { center, chances } = useAppearance(state => state.theme)
  const CenterIcon = icons[center]
  const { running, winner, sectors, start } = spin
  const { settings, error, warning } = spin.options
  const duration = running ? spin.duration : settings.random
    ? settings.min + '–' + settings.max : settings.fixed
  return <aside className={s.controls}>
    <div className={s.heading}>Управление
      <button className={s.speaker} title={muteLabel} aria-label={muteLabel}
        onClick={() => changeSound({muted:!muted})}>
        {muted ? <IconVolumeOff size={20}/> : <IconVolume size={20}/>}
      </button>
    </div>
    <div role="status" aria-atomic="true">
      {winner && spin.confirmed && <div className={s.result} style={{borderLeftColor:winner.film.color}}>
        <small>Победитель{chances && ' · ' + winner.chance}</small>
        <strong>{winner.film.title}</strong>
      </div>}
    </div>
    <Button fullWidth className={s.primary} size="lg" disabled={running || !sectors.length || !!spin.options.error}
      onClick={() => start()} leftSection={<IconPlayerPlayFilled size={18}/>}>
      {running ? 'Вращение…' : sectors.length === 1 ? 'Показать результат' : winner ? 'Крутить ещё раз' : 'Крутить'}
    </Button>
    {winner && spin.confirmed && sectors.length > 1 && <button className={s.edit} disabled={!!spin.options.error} onClick={() => start(true)}>
      Исключить и повторить
    </button>}
    <div className={s.sections}>
    {audioWarning && <div role="alert">{audioWarning}</div>}
    <Section title="Длительность" icon={<IconClock size={18} aria-hidden/>}
      value={error ? 'Ошибка' : duration + ' с'}>
      <Timing spin={spin}/>
    </Section>
    {error && <div id="timing-error" role="alert">{error}</div>}
    {warning && <div role="alert">{warning}</div>}
    <Section title="Режим" icon={<IconWheel size={18} aria-hidden/>} value="Обычный">
    <div className={s.modes}><b>Обычный</b><span>Выбывание</span><span>Турнир</span></div>
    <label className={s.label} htmlFor="split">Разделение секторов
      <span>{spin.options.settings.split ? 'до ×' + (spin.options.settings.split + 1) : 'Выкл.'}</span>
    </label>
    <input id="split" className={s.track} type="range" min={0} max={9} step={1}
      disabled={running || sectors.length < 2} value={spin.options.settings.split}
      aria-valuetext={spin.options.settings.split ? 'До ' + (spin.options.settings.split + 1) + ' частей' : 'Выключено'}
      onChange={e => spin.split(Number(e.target.value))}/>
    <small>Секторов · {sectors.length}</small>
    </Section>
    <Section title="Центр колеса" icon={<CenterIcon size={18} aria-hidden/>}>
      <CenterPicker/>
    </Section>
    </div>
  </aside>
}

function WheelScreen() {
  const spin = useSpin()
  const quickStart = useUI(state => state.quickStart)
  React.useEffect(() => {
    if (!quickStart || !useUI.getState().quickStart) return
    useUI.setState({ quickStart:false })
    spin.start()
  }, [quickStart, spin.start])
  const warning = useFilms(state => state.warning)
  return <>
    <Navigation locked={spin.running}/>
    <main>
      <header><h1>Колесо</h1></header>
      {warning && <p role="alert">{warning}</p>}
      <div className={s.workspace}>
        <Wheel spin={spin}/>
        <div className={s.sidebar}>
          <Controls spin={spin}/>
          <Participants locked={spin.running}/>
        </div>
      </div>
    </main>
  </>
}

export default function App() {
  const warning = useFilms(state => state.warning)
  const { wheel, settings } = useUI()
  const look = useAppearance()
  return <div className={s.app} style={themeStyle(look.theme)} data-bg={look.theme.background}>
    {settings ? <>
      <Navigation/>
      <main>
        <header><h1>Настройки</h1></header>
        <SettingsPage/>
      </main>
    </> : wheel ? <WheelScreen/> : <>
      <Navigation/>
      <main>
        <header><h1>Список фильмов</h1></header>{warning && <p role="alert">{warning}</p>}
        <FilmList/>
      </main>
    </>}
    {look.warning && <div className={s.notice} role="alert">{look.warning}</div>}
  </div>
}

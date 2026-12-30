import React from 'react'
import { create } from 'zustand'
import { Button, Switch, Tooltip } from '@mantine/core'
import {
  IconList, IconChartBar, IconSettings,
  IconPlayerPlayFilled, IconClock, IconVolume, IconVolumeOff, IconChevronDown, IconChevronUp,
  IconWheel, IconChevronRight
} from '@tabler/icons-react'
import s from './App.module.css'

import { usePresets } from './presets'
import BracketView from './BracketView'
import { useWheelControls } from './WheelControls'
import { Volume, volumeLabels } from './SoundSettings'
import { stageName } from './tournament'
import { ListPicker, UndoNotice } from './ListPicker'
import { saveGame, useHistoryStatus, type Game } from './history'
import { distribution } from './filmModel'
import { useFilms } from './films'

import WheelDisc from './WheelDisc'
import { useSpin, type Spin } from './useSpin'

import { CenterPicker, CenterPreview, icons } from './ImagePicker'
import { themeStyle, useAppearance } from './appearance'
import { changeSound, enableAudio, useSound, useAudioWarning } from './wheelAudio'

// Load on first visit. Render as soon as the import resolves, even on a fast local server.
function deferredPage(load: () => Promise<{ default: React.ComponentType }>) {
  let loaded: React.ComponentType | undefined
  return function Page() {
    const [Component, setComponent] = React.useState(() => loaded)
    const [failed, setFailed] = React.useState(false)
    React.useEffect(() => {
      if (Component) return
      let active = true
      load().then(module => {
        loaded = module.default
        if (active) setComponent(() => module.default)
      }, () => { if (active) setFailed(true) })
      return () => { active = false }
    }, [Component])
    if (Component) return <Component/>
    if (failed) return <p role="alert">
      Не удалось открыть раздел. <button onClick={()=>window.location.reload()}>Обновить страницу</button>
    </p>
    return <p role="status">Загрузка…</p>
  }
}

const HistoryPage = deferredPage(() => import('./HistoryPage'))
const SettingsPage = deferredPage(() => import('./SettingsPage'))
const FilmList = deferredPage(() => import('./FilmList'))

type Screen = 'films' | 'wheel' | 'history' | 'settings'
const useUI = create(() => ({ screen:'wheel' as Screen, folded:false, quickStart:false, resume:undefined as Game | undefined }))
const sections = [
  {id:'wheel',label:'Колесо',Icon:IconWheel},
  {id:'films',label:'Участники',Icon:IconList},
  {id:'history',label:'Статистика и история',Icon:IconChartBar},
  {id:'settings',label:'Настройки',Icon:IconSettings},
] as const

function Drafts({onResume}:{onResume:(game:Game)=>void}) {
  const {drafts,pending} = useHistoryStatus()
  if (!drafts.length) return null
  return <section className={s.drafts} aria-label="Можно продолжить">
    <strong>Можно продолжить</strong>
    {drafts.map(game => <div key={game.sessionId}>
      <span>{game.listName} · {game.mode === 'tournament' ? 'Турнир' : 'Выбывание'}
        <small>Раундов сыграно · {game.rounds.length}　{new Date(game.startedAt).toLocaleString('ru')}</small>
      </span>
      <button disabled={!!pending} onClick={()=>onResume(game)}>Продолжить</button>
      <button disabled={!!pending} onClick={()=>{
        if (window.confirm('Удалить незавершённую игру «'+game.listName+'» и все её раунды?'))
          void saveGame({game,expected:game.rounds.length,discard:true})
      }}>Удалить</button>
    </div>)}
  </section>
}

function Navigation({ locked = false }: { locked?: boolean }) {
  const screen = useUI(state=>state.screen)
  return <nav className={s.rail} aria-label="Разделы">
    <button className={s.brand} disabled={locked} aria-label="Открыть и запустить рулетку"
      title="Открыть и запустить рулетку" onClick={() => {
        enableAudio()
        useUI.setState({ screen:'wheel', quickStart:true })
        window.scrollTo({ top:0, behavior:'instant' })
      }}><IconPlayerPlayFilled size={21}/></button>
    {sections.map(({id,label,Icon}) =>
      <Tooltip key={label} label={label} position="right">
        <button disabled={locked && id !== 'wheel'} aria-label={label} aria-pressed={screen === id}
          onClick={() => { if (screen !== id) useUI.setState({screen:id}) }}><Icon /></button>
      </Tooltip>)}
  </nav>
}

const Participants = React.memo(function Participants({ locked, films, weighted, elimination, draw }:
  Pick<Spin,'films'|'weighted'|'elimination'|'draw'> & { locked:boolean }) {
  const { active, chance } = distribution(films, weighted)
  const folded = useUI(state => state.folded)
  const chances = useAppearance(state => state.theme.chances)
  return <aside className={s.list}>
    <button className={s.toggleList} onClick={()=>useUI.setState({folded:!folded})}
      aria-expanded={!folded} aria-controls="participants">
      {draw ? 'Турнирная сетка' : <>Участники <small>{active.length}</small></>}
      {folded?<IconChevronDown aria-hidden size={19}/>:<IconChevronUp aria-hidden size={19}/>}
    </button>
    <div id="participants" hidden={folded}>
      {draw ? <BracketView draw={draw}/> : <>
      {chances && active.length > 0 && <p className={s.rule}>{elimination ? 'Шансы на победу' : weighted ? 'С учётом весов' : 'Равные шансы'}</p>}
      <ol className={s.participantRows}>{active.map((film,index) => <li key={film.id} className={s.row}
        style={{background:'linear-gradient(95deg,#20232b 55%,'+film.color+'38)'}}>
        <small className={s.number}>{index+1}</small><i style={{background:film.color}}/><div className={s.title} title={film.title}>{film.title}</div>
        {chances && <span className={s.weight} title={'Вес · '+film.weight}>{String(film.weight).replace('.', ',')}</span>}
        {chances && <b>{chance(film)}</b>}
      </li>)}</ol>{!active.length && <small>{films.length ? 'Все участники временно исключены' : 'Добавьте участников в список'}</small>}
      </>}
      <button disabled={locked} className={s.edit} onClick={()=>useUI.setState({screen:'films'})}>
        <IconList size={18}/>К списку участников</button>
    </div>
  </aside>
})

function SpaceKey() {
  return <kbd className={s.spaceKey} aria-hidden="true">Space</kbd>
}

function Winner({ spin }: { spin: Spin }) {
  const chances = useAppearance(state => state.theme.chances)
  const { winner, sectors, options, start, confirm } = spin
  if (!winner) return null
  if (spin.pending) return <section className={s.winner} aria-label="Результат раунда">
    <div role="status" aria-atomic="true">
      {spin.draw ? <div className={s.caption}>Победитель пары</div> :
        <div className={s.outLabel}>Раунд {spin.removed.length+1} · Выбывает</div>}
      <h2 title={winner.film.title}>{winner.film.title}</h2>
    </div>
    <div className={s.actions}>
      {spin.countdown !== undefined ? <button className={spin.draw ? undefined : s.advance} onClick={()=>spin.setAutomatic(false)}>
        Остановить авто · {spin.countdown} с
      </button> : <button className={s.advance} onClick={spin.advance} aria-keyshortcuts="Space">
        {spin.draw ? 'Следующая пара' : 'Подтвердить'}<SpaceKey/>
      </button>}
    </div>
  </section>
  return <section className={s.winner} aria-label="Результат вращения">
    <div role="status" aria-atomic="true">
      <div className={s.caption}>{spin.draw ? 'Победитель турнира' : 'Победитель'}{chances && spin.mode === 'normal' && ' · ' + winner.chance}</div>
      <h2 title={winner.film.title}>{winner.film.title}</h2>
    </div>
    <div className={s.actions}>
      <button onClick={confirm} aria-keyshortcuts="Space">Подтвердить<SpaceKey/></button>
      {!spin.draw && sectors.length > 1 && <>
        <button disabled={!!options.error} onClick={() => start()}>Ещё раз</button>
        <button disabled={!!options.error} onClick={() => start(true)}>Исключить и повторить</button>
      </>}
    </div>
  </section>
}

function Wheel({ spin }: { spin: Spin }) {
  const films = useFilms(state => state.films)
  const caption = React.useRef<HTMLElement>(null)
  const {liveSector, running, pointed} = spin
  React.useLayoutEffect(() => {
    const node = caption.current!
    function show(sector: Spin['pointed']) {
      const title = sector?.film.title
      node.textContent = title ?? (films.length ? "Нет активных участников" : "Добавьте участников")
      if (title) node.title = title
      else node.removeAttribute('title')
    }
    show(running ? liveSector.getState() ?? pointed : pointed)
    if (running) return liveSector.subscribe(sector => { if (sector) show(sector) })
  }, [liveSector, running, pointed, films])
  return <section className={s.stage}>
    <strong ref={caption}/>
    <div className={s.wheelArea}>
      <WheelDisc spin={spin} center={<CenterPreview/>} result={<Winner spin={spin}/>}/>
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
  const {center:showCenter,volume:showVolume} = useWheelControls()
  const muted = useSound(state => state.muted)
  const volume = useSound(state => state.volume)
  const audioWarning = useAudioWarning()
  const muteLabel = muted ? 'Включить звук' : 'Выключить звук'
  const { center, chances } = useAppearance(state => state.theme)
  const CenterIcon = icons[center]
  const { running, winner, sectors, start } = spin
  const launchButton = React.useRef<HTMLButtonElement>(null)
  const disabled = running || !sectors.length || (!spin.pending && !spin.finished && !!spin.options.error)
  const showingResult = !!winner && !spin.confirmed
  const primaryShortcut = !disabled && (!showingResult || spin.pending)
  const handleSpace = React.useEffectEvent((event: KeyboardEvent, button: HTMLButtonElement) => {
    if (running || spin.saving || (!showingResult && disabled)) return false
    event.preventDefault()
    if (spin.pending) spin.advance()
    else if (showingResult) spin.confirm()
    else button.click()
    return true
  })
  React.useEffect(() => {
    let held = false
    function release(event: KeyboardEvent) {
      if (event.code === 'Space') held = false
    }
    function onSpace(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.defaultPrevented || event.isComposing ||
          event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
      const button = launchButton.current
      if (!button || (event.target !== document.body && event.target !== button) || document.body.isContentEditable ||
          button.closest('[inert]') || document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')) return
      if (event.repeat) {
        if (held) event.preventDefault()
        return
      }
      held = handleSpace(event, button)
    }
    window.addEventListener('keydown', onSpace)
    window.addEventListener('keyup', release)
    return () => {
      window.removeEventListener('keydown', onSpace)
      window.removeEventListener('keyup', release)
    }
  }, [])
  const { settings, error, warning } = spin.options
  const duration = running ? spin.duration : settings.random
    ? settings.min + '–' + settings.max : settings.fixed
  const next = spin.pending ? (spin.draw ? 'Следующая пара' : 'Подтвердить')
    : spin.finished ? 'Новая игра' : spin.elimination && spin.removed.length ? 'Следующий раунд'
    : sectors.length === 1 ? 'Показать результат' : winner ? 'Крутить ещё раз' : 'Крутить'
  return <aside className={s.controls}>
    <div className={s.heading}>Управление
      <button className={s.speaker} title={muteLabel} aria-label={muteLabel}
        onClick={() => changeSound({muted:!muted})}>
        {muted ? <IconVolumeOff size={20}/> : <IconVolume size={20}/>}
      </button>
    </div>
    <div role="status" aria-atomic="true">
      {winner && !spin.pending && <div className={s.result} style={{borderLeftColor:winner.film.color}}>
        <small>{spin.draw ? 'Победитель турнира' : 'Победитель'}{chances && spin.mode === 'normal' && ' · ' + winner.chance}</small>
        <strong>{winner.film.title}</strong>
      </div>}
    </div>
    {spin.mode !== 'normal' && <div className={s.round}>
      {spin.draw ? <>
        <b>{spin.finished ? 'Турнир завершён' : stageName(spin.draw.rounds[spin.draw.stage].length)}</b>
        <span>Пара {spin.draw.index+1} / {spin.draw.rounds[spin.draw.stage].length}</span>
        {spin.films.map(f=><div key={f.id} className={s.seed}>
          <i style={{background:f.color}}/><span title={f.title}>{f.title}</span>
          {chances && <b>{sectors.find(x=>x.film.id===f.id)?.chance}</b>}
        </div>)}
        {!spin.inSession && spin.films.length>1 && <button className={s.redraw} onClick={()=>spin.reset()}>Новая жеребьёвка</button>}
      </> : <>
      <b>{spin.finished ? 'Игра завершена' : spin.films.length > 1 ? 'Раунд '+(spin.removed.length+1) : 'Выбывание'}</b>
      <span>В игре · {spin.films.length}</span>
      {!spin.finished && spin.films.length > 1 && <small>Чем больше сектор, тем выше риск выбывания.</small>}
      </>}
      {!spin.finished && spin.films.length > 1 && <>
        <div className={s.autoRow}>
          <label htmlFor="auto-rounds">Автораунды</label>
          <Switch id="auto-rounds" checked={spin.automatic} color="var(--accent)"
            onChange={event=>spin.setAutomatic(event.currentTarget.checked)}/>
        </div>
        {spin.automatic && <>
          <div className={s.autoRow}>
            <label htmlFor="round-delay">Пауза между раундами</label>
            <b>{spin.pause} с</b>
          </div>
          <input className={s.track} type="range" id="round-delay" min={1} max={30}
            value={spin.pause} aria-valuetext={spin.pause+' с'}
            onChange={event=>spin.setPause(event.currentTarget.valueAsNumber)}/>
          {spin.countdown !== undefined && <small className={s.countdown}>
            {spin.draw ? 'Следующая пара' : 'Следующий раунд'} через {spin.countdown} с
          </small>}
        </>}
      </>}
      {spin.removed.length > 0 && <details>
        <summary>Выбыли · {spin.removed.length}</summary>
        <ol>{spin.removed.map(f=><li key={f.id}>{f.title}</li>)}</ol>
      </details>}
    </div>}
    <Button ref={launchButton} fullWidth className={s.primary} size="lg" disabled={disabled}
      aria-keyshortcuts={primaryShortcut ? 'Space' : undefined}
      onClick={() => spin.pending ? spin.advance() : spin.finished ? spin.reset() : start()} leftSection={<IconPlayerPlayFilled size={18}/>}>
      {running ? 'Вращение…' : spin.countdown !== undefined ? (spin.draw ? 'Следующая пара' : 'Крутить сейчас') : next}
      {primaryShortcut && <SpaceKey/>}
    </Button>
    {spin.inSession && !spin.finished && <button className={s.edit} disabled={running} onClick={()=>spin.reset()}>
      Сбросить игру
    </button>}
    {!spin.draw && winner && spin.confirmed && sectors.length > 1 && <button className={s.edit} disabled={!!spin.options.error} onClick={() => start(true)}>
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
    <Section title="Режим" icon={<IconWheel size={18} aria-hidden/>} value={spin.draw ? 'Турнир' : spin.elimination ? 'Выбывание' : 'Обычный'}>
    <div className={s.modes}>
      <button disabled={running} aria-pressed={spin.mode==='normal'} onClick={()=>spin.mode!=='normal' && spin.reset('normal')}>Обычный</button>
      <button disabled={running} aria-pressed={spin.elimination} onClick={()=>!spin.elimination && spin.reset('elimination')}>Выбывание</button>
      <button disabled={running} aria-pressed={!!spin.draw} onClick={()=>!spin.draw && spin.reset('tournament')}>Турнир</button>
    </div>
    <label className={s.label} htmlFor="split">Разделение секторов
      <span>{spin.options.settings.split ? 'до ×' + (spin.options.settings.split + 1) : 'Выкл.'}</span>
    </label>
    <input id="split" className={s.track} type="range" min={0} max={9} step={1}
      disabled={running || sectors.length < 2} value={spin.options.settings.split}
      aria-valuetext={spin.options.settings.split ? 'До ' + (spin.options.settings.split + 1) + ' частей' : 'Выключено'}
      onChange={e => spin.split(Number(e.target.value))}/>
    <small>Секторов · {sectors.length}</small>
    </Section>
    {spin.options.temporary && <small>Игра из другого списка. Изменения действуют только до конца игры.</small>}
    {showCenter && <Section title="Центр колеса" icon={<CenterIcon size={18} aria-hidden/>}>
      <CenterPicker/>
    </Section>}
    {showVolume && <Section title="Звук" value={muted ? 'Выкл.' : volume+'%'}
      icon={muted ? <IconVolumeOff size={18} aria-hidden/> : <IconVolume size={18} aria-hidden/>}>
      <div className={s.wheelVolume}>
        {(['volume','music','mechanics','victory'] as const).map(channel=>
          <div key={channel}>
            <label htmlFor={'sound-'+channel}>{volumeLabels[channel]}</label>
            <Volume channel={channel}/>
          </div>)}
      </div>
    </Section>}
    </div>
  </aside>
}

function WheelScreen() {
  const spin = useSpin()
  const resume = useUI(state => state.resume)
  React.useEffect(() => {
    if (!resume) return
    spin.restore(resume)
    useUI.setState({resume:undefined})
  },[resume])
  const quickStart = useUI(state => state.quickStart)
  React.useEffect(() => {
    if (!quickStart || !useUI.getState().quickStart) return
    useUI.setState({ quickStart:false })
    spin.start()
  }, [quickStart, spin.start])
  const warning = useFilms(state => state.warning)
  return <>
    <Navigation locked={spin.running || (spin.inSession && !spin.finished)}/>
    <main>
      <header><h1>Колесо</h1>{spin.game && !spin.finished
        ? <span className={s.gameName}>{spin.game.listName}</span>
        : <ListPicker compact locked={spin.running || (spin.inSession && !spin.finished)}/>}</header>
      {!spin.inSession && !spin.running && !spin.winner && <Drafts onResume={spin.restore}/>}
      {warning && <p role="alert">{warning}</p>}
      <div className={s.workspace}>
        <Wheel spin={spin}/>
        <div className={s.sidebar}>
          <Controls spin={spin}/>
          <Participants draw={spin.draw} films={spin.films} weighted={spin.weighted} elimination={spin.elimination}
            locked={spin.running || (spin.inSession && !spin.finished)}/>
        </div>
      </div>
    </main>
  </>
}

export default function App() {
  const {error:historyError,pending} = useHistoryStatus()
  const warning = useFilms(state => state.warning)
  const listId = useFilms(state => state.listId)
  const saveWarning = usePresets(state=>state.warning)
  const presetWarning = useFilms(state => state.presetWarning)
  const busy = useFilms(state => state.busy)
  const screen = useUI(state=>state.screen)
  React.useLayoutEffect(()=>{window.scrollTo({top:0,behavior:'instant'})},[screen])
  const theme = useAppearance(state => state.theme)
  const appearanceWarning = useAppearance(state => state.warning)
  return <div className={s.app} style={themeStyle(theme)} data-bg={theme.background} inert={busy || !!pending} aria-busy={busy || !!pending}>
    {screen === 'history' ? <>
      <Navigation/>
      <main>
        <header><h1>Статистика и история</h1></header>
        <HistoryPage/>
      </main>
    </> : screen === 'settings' ? <>
      <Navigation/>
      <main>
        <header><h1>Настройки</h1></header>
        {warning && <p role="alert">{warning}</p>}
        <SettingsPage key={listId}/>
      </main>
    </> : screen === 'wheel' ? <WheelScreen key={listId}/> : <>
      <Navigation/>
      <main>
        <header><h1>Список участников</h1></header>{warning && <p role="alert">{warning}</p>}
        <Drafts onResume={resume => useUI.setState({resume,screen:'wheel',quickStart:false})}/>
        <FilmList key={listId}/>
      </main>
    </>}
    {saveWarning && <div className={s.notice} role="alert">{saveWarning}</div>}
    <UndoNotice/>
    {presetWarning && <div role="alert" className={s.notice}>{presetWarning} <button aria-label="Закрыть предупреждение" onClick={()=>useFilms.setState({presetWarning:''})}>×</button></div>}
    {historyError && <div role="alert" className={s.notice}>{historyError}</div>}
    {appearanceWarning && <div className={s.notice} role="alert">{appearanceWarning}</div>}
  </div>
}

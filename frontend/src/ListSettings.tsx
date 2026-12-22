import { useState } from 'react'
import { NativeSelect, Switch } from '@mantine/core'
import { IconList } from '@tabler/icons-react'
import { useFilms, updateListSettings } from './films'
import { sources, timingKeys, validOptions, type Overrides, type Settings, type Source } from './gameSettings'
import { currentGlobals, timing } from './spinSettings'
import { usePresets } from './presets'
import { useAppearance } from './appearance'
import { useTrack } from './audioLibrary'
import type { FilmList } from './storage/types'
import s from './Appearance.module.css'

const modes = [
  {value:'normal',label:'Обычный'},
  {value:'elimination',label:'Выбывание'},
  {value:'tournament',label:'Турнир'},
]
const splits = Array.from({length:10},(_,i)=>({value:String(i),label:i ? 'До ×'+(i+1) : 'Выкл.'}))
const pauses = Array.from({length:30},(_,i)=>({value:String(i+1),label:(i+1)+' с'}))

function Duration({settings,change}:{settings:Settings; change:(patch:Overrides)=>void}) {
  const [draft,setDraft] = useState<ReturnType<typeof timing>>()
  const value = draft ?? timing(settings)
  function field(key:'fixed'|'min'|'max',label:string) {
    return <label>{label}
      <input type="number" min={1} max={120} step={1} value={value[key]}
        aria-invalid={!!draft} aria-describedby={draft ? 'duration-warning' : undefined}
        onChange={event=>{
          const next = {...value,[key]:event.target.value}
          if (validOptions(next)) {
            setDraft(undefined)
            change(next)
          } else setDraft(next)
        }}/>
      с
    </label>
  }
  return <div className={s.duration}>
    <NativeSelect aria-label="Тип длительности" value={settings.random ? 'random' : 'fixed'}
      data={[{value:'fixed',label:'Фиксированная'},{value:'random',label:'Случайная'}]}
      onChange={event=>{
        setDraft(undefined)
        change({random:event.currentTarget.value === 'random'})
      }}/>
    <div>{value.random ? <>{field('min','От')}{field('max','До')}</> : field('fixed','Время')}</div>
    {draft && <small id="duration-warning" role="alert">Не сохранено. Укажите целые секунды от 1 до 120. Минимум не может превышать максимум.</small>}
  </div>
}

function GameOptions({list}:{list:FilmList}) {
  const local = list.gameSettings ?? {}
  const settings = {...currentGlobals(),...local}
  function change(patch:Overrides) {
    updateListSettings(list.id,{gameSettings:{...local,...patch}})
  }
  function toggle(key:Source,enabled:boolean) {
    if (enabled) return change(key === 'fixed' ? timing(settings) : {[key]:settings[key]})
    const next = {...local}
    if (key === 'fixed') timingKeys.forEach(field=>delete next[field])
    else delete next[key]
    updateListSettings(list.id,{gameSettings:next})
  }
  function control(key:Source) {
    if (key === 'fixed') return <Duration settings={settings} change={change}/>
    if (key === 'automatic') return <NativeSelect aria-label={sources[key]}
      data={[{value:'off',label:'Выкл.'},{value:'on',label:'Вкл.'}]}
      value={settings.automatic ? 'on' : 'off'} onChange={e=>change({automatic:e.currentTarget.value === 'on'})}/>
    return <NativeSelect aria-label={sources[key]} value={String(settings[key])}
      data={key === 'mode' ? modes : key === 'split' ? splits : pauses}
      onChange={e=>change({[key]:key === 'mode' ? e.currentTarget.value : Number(e.currentTarget.value)})}/>
  }
  const values:Record<Source,string> = {
    mode:modes.find(item=>item.value === settings.mode)!.label,
    fixed:(settings.random ? settings.min+'–'+settings.max : settings.fixed)+' с',
    split:splits[settings.split].label,
    automatic:settings.automatic ? 'Вкл.' : 'Выкл.',
    pause:settings.pause+' с',
  }
  return <>{(Object.keys(sources) as Source[]).map(key=>{
    const enabled = local[key] !== undefined
    return <div className={s.gameOption} key={key}>
      <Switch color="var(--accent)" label={sources[key]} checked={enabled}
        description={enabled ? 'Для списка' : 'Общее значение'}
        onChange={e=>toggle(key,e.currentTarget.checked)}/>
      {enabled ? control(key) : <span>{values[key]}</span>}
    </div>
  })}</>
}

export default function ListSettings() {
  const {lists,listId,busy,warning} = useFilms()
  const items = usePresets(state=>state.items)
  const uploading = useAppearance(state=>state.pendingUploads > 0)
  const loading = useTrack(state=>state.busy)
  const [selectedId,setSelectedId] = useState(listId)
  const list = lists.find(item=>item.id === selectedId) ?? lists.find(item=>item.id === listId)
  const active = list?.id === listId
  return <>
    <h2 id="lists"><IconList aria-hidden/>Списки</h2>
    <section className={s.panel+' '+s.overview} aria-labelledby="lists">
      <div className={s.listTitle}>
        <NativeSelect aria-label="Список для настройки" value={list?.id ?? ''}
          disabled={!lists.length || busy} onChange={event=>setSelectedId(event.currentTarget.value)}
          data={lists.map(item=>({value:item.id,label:item.name}))}/>
        {list && active && <span>На колесе</span>}
      </div>
      {list ? <>
        <div className={s.gameOption}>
          <label htmlFor="list-preset">Оформление и звук</label>
          <NativeSelect id="list-preset" value={list.preset ?? ''}
            disabled={!items || busy || !!warning || (active && (uploading || loading))}
            onChange={event=>{
              const preset = event.currentTarget.value || undefined
              updateListSettings(list.id,{preset})
            }}>
            <option value="">Глобальные настройки</option>
            {list.preset && !items?.some(item=>item.name === list.preset) &&
              <option disabled value={list.preset}>{list.preset} (недоступен)</option>}
            {items?.map(item=><option key={item.name} value={item.name}>{item.name}</option>)}
          </NativeSelect>
        </div>
        <div className={s.gameHint}>
          <h3>Игровые параметры</h3>
          <small>Включите переключатель, чтобы задать значение для этого списка. При отключении вернётся общее значение.</small>
        </div>
        <GameOptions key={list.id} list={list}/>
      </> : <p role="status">Нет доступных списков</p>}
    </section>
  </>
}

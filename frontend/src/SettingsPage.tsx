import { useFilms } from './films'
import ListSettings from './ListSettings'
import AccessibilitySettings from './AccessibilitySettings'
import { WheelControlSwitch } from './WheelControls'
import { confirmRemoval } from './presets'
import React, { useRef, useState } from 'react'
import { StorageSettings } from './StorageSettings'
import { checkAddition, imageBytes } from './storage/quota'
import Presets from './PresetPanel'
import EffectSettings from './EffectSettings'
import SoundSettings from './SoundSettings'
import { ColorInput, Switch } from '@mantine/core'
import { IconAccessible, IconPalette, IconPlus, IconCheck, IconWheel, IconMovie, IconSparkles,
  IconDice5, IconPhoto, IconBan, IconX, IconMusic, IconList, IconDatabase } from '@tabler/icons-react'
import { prepareImage, useAppearance } from './appearance'
import s from './Appearance.module.css'

export const icons = [IconMovie, IconSparkles, IconDice5, IconPhoto, IconBan, IconPhoto]
const names = ['Кино','Искры','Кубик','Пейзаж','Без изображения','Своё изображение']
const colors = ['#397ff4','#53ab66','#4fbfa9','#edaa35','#e87779','#a07be9']

function Upload({ center = false }: { center?: boolean }) {
  const { change } = useAppearance()
  const input = useRef<HTMLInputElement>(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  return <>
    <button className={s.upload} disabled={busy} onClick={() => input.current?.click()}>
      <IconPlus size={center ? 20 : 34}/>{busy ? 'Загрузка…' : center ? 'Своё изображение' : 'Загрузить фон'}
    </button>
    <input ref={input} hidden type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={async event => {
      const files = Array.from(event.target.files ?? [])
      event.target.value = ''
      if (!files.length) return
      useAppearance.setState(state=>({pendingUploads:state.pendingUploads+1}))
      setBusy(true)
      setError('')
      try {
        const existing = new Set(useAppearance.getState()[center ? 'centers' : 'backgrounds'])
        const additions: string[] = []
        let bytes = 0
        let data = ''
        for (const file of files) {
          data = await prepareImage(file, center)
          if (existing.has(data)) continue
          bytes += imageBytes(data)
          checkAddition(bytes)
          existing.add(data)
          additions.push(data)
        }
        change(center ? { image:data, center:5 } : { photo:data, background:'custom' },additions)
      } catch (e) {
        setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'Не удалось прочитать изображение.')
      } finally {
        useAppearance.setState(state=>({pendingUploads:state.pendingUploads-1}))
        setBusy(false)
      }
    }}/>
    {error && <small role="alert">{error} <button onClick={() => setError('')}>Закрыть</button></small>}
  </>
}

function Gallery({ center = false }: { center?: boolean }) {
  const { theme, backgrounds, centers, change, remove } = useAppearance()
  const items = center ? centers : backgrounds
  const selected = center ? theme.center === 5 && theme.image : theme.background === 'custom' && theme.photo
  return <div className={s.gallery}>
    <small>{center ? 'Мои изображения' : 'Мои фоны'} · {items.length}</small>
    {items.length > 0 && <div className={s.thumbs} data-center={center}>
      {items.map((src,i) => {
        const name = (center ? 'Изображение ' : 'Фон ') + (i+1)
        return <div key={i}>
          <button aria-pressed={src === selected} aria-label={name} title={name}
            onClick={() => change(center ? {image:src,center:5} : {photo:src,background:'custom'})}>
            <img src={src} alt="" loading="lazy"/>
            {src === selected && <IconCheck size={16}/>}
          </button>
          <button className={s.delete} title="Удалить" aria-label={'Удалить: '+name}
            onClick={async () => {
              if (await confirmRemoval({field:center ? 'image' : 'photo',src})) remove(center,src)
            }}><IconX size={14}/></button>
        </div>
      })}
    </div>}
  </div>
}

export function CenterPicker() {
  const { theme, change } = useAppearance()
  return <div className={s.picker}>
    <div className={s.icons}>
      {icons.slice(0,5).map((Icon,i) =>
        <button key={i} title={names[i]} aria-label={names[i]} aria-pressed={theme.center === i}
          onClick={() => change({center:i})}>
          <Icon size={21}/>
        </button>)}
    </div>
    <Upload center/>
    <Gallery center/>
  </div>
}

const groups = [
  {title:'Пресеты', links:[
    {id:'appearance',label:'Внешний вид',Icon:IconPalette},
    {id:'wheel-style',label:'Колесо',Icon:IconWheel},
    {id:'sound',label:'Звук',Icon:IconMusic},
    {id:'effects',label:'Эффекты',Icon:IconSparkles},
  ]},
  {title:'Списки', links:[{id:'lists',label:'Настройки списков',Icon:IconList}]},
  {title:'Устройство', links:[{id:'accessibility',label:'Доступность',Icon:IconAccessible}]},
  {title:'Хранилище', links:[{id:'storage',label:'Данные и медиатека',Icon:IconDatabase}]},
]
const links = groups.flatMap(group=>group.links)

export default function SettingsPage() {
  const linked = useFilms(state=>state.lists.find(item=>item.id === state.listId)?.preset)
  const [section,setSection] = useState('appearance')
  const { theme, change } = useAppearance()
  const [draft,setDraft] = useState<string>()
  const page = useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const root = page.current!
    const headings = links.map(link=>document.getElementById(link.id)!)
    // The header scrolls away before the sidebar reaches its sticky position.
    function updateTop() {
      const top = Math.max(0, root.getBoundingClientRect().top)
      root.style.setProperty('--settings-top', top + 'px')
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
      const threshold = Math.max(100,window.innerHeight * 0.18)
      let current = headings[0]
      for (const heading of headings) {
        if (atEnd || heading.getBoundingClientRect().top <= threshold) current = heading
      }
      setSection(current.id)
    }
    const observer = new ResizeObserver(updateTop)
    observer.observe(root.firstElementChild!)
    updateTop()
    window.addEventListener('scroll', updateTop, {passive:true})
    window.addEventListener('resize', updateTop)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', updateTop)
      window.removeEventListener('resize', updateTop)
    }
  }, [])
  return <div className={s.page} ref={page}>
    <div className={s.content}>
      <h2 id="appearance"><IconPalette/>Внешний вид</h2>
      <section className={s.panel}>
        <div className={s.background}>
          <h3>Фон приложения</h3>
          <div className={s.tiles}>
            <Upload/>
            {(['plain','stars'] as const).map((id,i) =>
              <button key={id} className={id === 'stars' ? s.stars : undefined}
                aria-pressed={theme.background === id} onClick={() => change({background:id})}>
                {theme.background === id && <IconCheck size={20}/>}
                <span>{['Однотонный','Созвездия'][i]}</span>
              </button>)}
          </div>
          <Gallery/>
          <small>PNG, JPEG, WebP или GIF до 10 МБ на файл</small>
        </div>
        <div className={s.row}>
          <label htmlFor="accent">Основной цвет</label>
          <div className={s.swatches}>{colors.map(color => <button key={color} style={{background:color}}
            aria-label={'Цвет '+color} aria-pressed={theme.accent === color}
            onClick={() => {setDraft(undefined);change({accent:color})}}>
            {theme.accent === color && <IconCheck size={17}/>}
          </button>)}</div>
          <ColorInput id="accent" format="hex" w={136} value={draft ?? theme.accent}
            onBlur={() => setDraft(undefined)} onChange={value => {
              setDraft(value)
              if (/^#[0-9a-f]{6}$/i.test(value)) {change({accent:value});setDraft(undefined)}
            }}/>
        </div>
        <div className={s.row}>
          <label htmlFor="chances">Показывать шансы на победу и веса</label>
          <Switch id="chances" color={theme.accent} checked={theme.chances}
            onChange={e => change({chances:e.currentTarget.checked})}/>
        </div>
      </section>
      <h2 id="wheel-style"><IconWheel/>Колесо</h2>
      <section className={s.panel}>
        <div className={s.row}>
          <label htmlFor="ticks">Деления на ободе</label>
          <Switch id="ticks" color={theme.accent} checked={theme.ticks}
            onChange={e => change({ticks:e.currentTarget.checked})}/>
        </div>
        <WheelControlSwitch control="center"/>
        <div className={s.center}>
          <div className={s.sample}><CenterPreview/></div>
          <div><h3>Центр колеса</h3><CenterPicker/><small>PNG, JPEG, WebP или GIF до 10 МБ на файл</small></div>
        </div>
      </section>
      <SoundSettings/>
      <EffectSettings/>
      <ListSettings/>
      <AccessibilitySettings/>
      <StorageSettings/>
    </div>
    <aside className={s.aside}>
      <nav aria-label="Разделы настроек">
        {groups.map(group=><div key={group.title} className={s.navGroup}>
          <strong>{group.title}</strong>
          {group.links.map(({id,label,Icon})=><a key={id} href={'#'+id}
            aria-current={section === id ? 'location' : undefined}>
            <Icon size={17} aria-hidden/>{label}
          </a>)}
        </div>)}
      </nav>

      <Presets key={linked ?? ''} clearDraft={()=>setDraft(undefined)}/>
    </aside>
  </div>
}

export function CenterPreview() {
  const { center, image } = useAppearance(state => state.theme)
  const Icon = icons[center]
  if (center === 4) return null
  return center === 5 ? <img src={image} alt=""/> : <Icon size="55%" stroke={1.6}/>
}

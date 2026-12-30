import { stopPreview } from './wheelAudio'
import { useFilms } from './films'
import ListSettings from './ListSettings'
import AccessibilitySettings from './AccessibilitySettings'
import { WheelControlSwitch } from './WheelControls'
import { CenterPicker, CenterPreview, Upload, Gallery } from './ImagePicker'
import React, { useRef, useState } from 'react'
import { StorageSettings } from './StorageSettings'
import Presets from './PresetPanel'
import EffectSettings from './EffectSettings'
import SoundSettings from './SoundSettings'
import { ColorInput, Switch, TextInput } from '@mantine/core'
import { rimDefaults, rimStyles, separators } from './appearanceFormat'
import { WheelRim } from './WheelRim'
import { IconAccessible, IconChevronRight, IconPalette, IconCheck, IconWheel, IconSparkles,
  IconPhoto, IconMusic, IconList, IconDatabase } from '@tabler/icons-react'
import { useAppearance } from './appearance'
import PointerArt from './PointerArt'
import s from './Appearance.module.css'

const colors = ['#397ff4','#53ab66','#4fbfa9','#edaa35','#e87779','#a07be9']

const rimNames = {ticks:'Деления',lights:'Огни',text:'Надпись',credits:'Титры',off:'Без декора'}
const separatorNames = {'•':'Точка','◆':'Ромб','★':'Звезда','|':'Вертикальная черта'}

function RimPicker() {
  const {theme,change} = useAppearance()
  const {rim,rimText,rimSeparator,rotateText} = theme
  const lettering = rim === 'text' || rim === 'credits'
  return <div className={s.pointerPicker}>
    <h3 id="rim-title">Внешнее кольцо</h3>
    <div className={s.pointerStyles+' '+s.rimStyles} role="group" aria-labelledby="rim-title">
      {rimStyles.map(style=><button key={style} aria-pressed={rim === style}
        onClick={()=>change({rim:style,ticks:style === 'ticks'})}>
        <WheelRim sample rim={style} rimText={rimText} rimSeparator={rimSeparator} rotateText={false}/>
        {rimNames[style]}
        {rim === style && <IconCheck className={s.pointerCheck} size={15} aria-hidden/>}
      </button>)}
    </div>
    {lettering && <div className={s.rimOptions}>
      <TextInput label="Текст на кольце" value={rimText} placeholder={rimDefaults.rimText}
        description={'Надпись повторяется по кругу · '+Array.from(rimText).length+' из 60'}
        onChange={event=>change({rimText:Array.from(event.currentTarget.value).slice(0,60).join('')})}
        onBlur={()=>{if (!rimText.trim()) change({rimText:rimDefaults.rimText})}}/>
      <div className={s.separators} role="group" aria-label="Разделитель">
        <span>Разделитель</span>
        {separators.map(value=><button key={value} title={separatorNames[value]} aria-label={separatorNames[value]}
          aria-pressed={rimSeparator === value} onClick={()=>change({rimSeparator:value})}>{value}</button>)}
      </div>
      <Switch label="Вращать надпись" checked={rotateText} color="var(--accent)"
        onChange={event=>change({rotateText:event.currentTarget.checked})}/>
    </div>}
  </div>
}

const pointerNames = {drop:'Капля',lever:'Язычок',cat:'Кошка',custom:'Своя картинка'}
const pointerStyles = ['drop','lever','cat','custom'] as const

function PointerPicker() {
  const {theme,centers,backgrounds,change} = useAppearance()
  const custom = theme.pointer === 'custom'
  const [choosing,setChoosing] = useState(custom)
  React.useEffect(()=>setChoosing(custom),[custom])
  const images = React.useMemo(()=>[...new Set([...centers,...backgrounds])],[centers,backgrounds])
  return <div className={s.pointerPicker}>
    <h3 id="pointer-title">Указатель</h3>
    <div className={s.pointerStyles} role="group" aria-labelledby="pointer-title">
      {pointerStyles.map(style=><button key={style} aria-pressed={theme.pointer === style}
        aria-expanded={style === 'custom' ? choosing : undefined}
        aria-controls={style === 'custom' ? 'pointer-options' : undefined}
        onClick={()=>{
          if (style === 'custom') { setChoosing(!choosing); return }
          setChoosing(false)
          change({pointer:style,pointerImage:''})
        }}>
        {style === 'custom' && !custom ? <IconPhoto size={36} aria-hidden/> :
          <svg viewBox="-46 -26 92 100" aria-hidden="true"><PointerArt theme={theme} style={style}/></svg>}
        {pointerNames[style]}
        {theme.pointer === style && <IconCheck className={s.pointerCheck} size={15} aria-hidden/>}
      </button>)}
    </div>
    <div id="pointer-options" hidden={!choosing}>
      <div className={s.picker}>
        <Upload pointer/>
        <small>PNG, JPEG, WebP или GIF до 10 МБ. Картинка появится в разделе «Мои изображения».</small>
        {images.length > 0 && <>
          <strong>Изображения и фоны</strong>
          <div className={s.pointerGallery}>
            {images.map((src,i)=><button key={i} aria-pressed={theme.pointerImage === src}
              aria-label={'Изображение указателя '+(i+1)}
              onClick={()=>change({pointer:'custom',pointerImage:src})}>
              <img src={src} alt="" loading="lazy"/>
              {theme.pointerImage === src && <IconCheck className={s.pointerCheck} size={15} aria-hidden/>}
            </button>)}
          </div>
        </>}
        {custom && <>
          <label htmlFor="pointer-size">Размер картинки · {theme.pointerSize}%</label>
          <input type="range" id="pointer-size" min="50" max="150" step="5" value={theme.pointerSize}
            aria-valuetext={theme.pointerSize+'%'} onChange={e=>change({pointerSize:e.currentTarget.valueAsNumber})}/>
          <Switch label="Треугольник под картинкой" color="var(--accent)" checked={theme.pointerTip}
            onChange={e=>change({pointerTip:e.currentTarget.checked})}/>
        </>}
      </div>
    </div>
  </div>
}

type SettingsLink = { id:string, label:string, heading?:string, Icon:typeof IconPalette }
const groups: { title:string, links:SettingsLink[] }[] = [
  {title:'Пресеты', links:[
    {id:'appearance',label:'Внешний вид',Icon:IconPalette},
    {id:'wheel-style',label:'Колесо',Icon:IconWheel},
    {id:'sound',label:'Звук',Icon:IconMusic},
    {id:'effects',label:'Эффекты',Icon:IconSparkles},
  ]},
  {title:'Списки', links:[{id:'lists',label:'Настройки списков',heading:'Списки',Icon:IconList}]},
  {title:'Устройство', links:[{id:'accessibility',label:'Доступность',Icon:IconAccessible}]},
  {title:'Хранилище', links:[{id:'storage',label:'Данные и медиатека',heading:'Хранилище',Icon:IconDatabase}]},
]
const links = groups.flatMap(group=>group.links)

const collapsed = new Set<string>()

function SettingsSection({id, children}:{id:string, children:React.ReactNode}) {
  const {Icon, heading, label} = links.find(link=>link.id === id)!
  const [initialOpen] = useState(()=>!collapsed.has(id))
  return <details className={s.settingsSection} open={initialOpen} onToggle={event=>{
    if (event.currentTarget.open) collapsed.delete(id)
    else {
      collapsed.add(id)
      if (id === 'sound') stopPreview()
    }
  }}>
    <summary id={id}>
      <h2><Icon aria-hidden/>{heading ?? label}<IconChevronRight size={18} aria-hidden/></h2>
    </summary>
    {children}
  </details>
}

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
      const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1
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
      <SettingsSection id="appearance">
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
      </SettingsSection>
      <SettingsSection id="wheel-style">
      <section className={s.panel}>
        <RimPicker/>
        <WheelControlSwitch control="center"/>
        <PointerPicker/>
        <div className={s.center}>
          <div className={s.sample}><CenterPreview/></div>
          <div><h3>Центр колеса</h3><CenterPicker/><small>PNG, JPEG, WebP или GIF до 10 МБ на файл</small></div>
        </div>
      </section>
      </SettingsSection>
      <SettingsSection id="sound"><SoundSettings/></SettingsSection>
      <SettingsSection id="effects"><EffectSettings/></SettingsSection>
      <SettingsSection id="lists"><ListSettings/></SettingsSection>
      <SettingsSection id="accessibility"><AccessibilitySettings/></SettingsSection>
      <SettingsSection id="storage"><StorageSettings/></SettingsSection>
    </div>
    <aside className={s.aside}>
      <nav aria-label="Разделы настроек">
        {groups.map(group=><div key={group.title} className={s.navGroup}>
          <strong>{group.title}</strong>
          {group.links.map(({id,label,Icon})=><a key={id} href={'#'+id} onClick={()=>{
              const panel = document.getElementById(id)?.closest('details')
              if (panel) panel.open = true
            }}
            aria-current={section === id ? 'location' : undefined}>
            <Icon size={17} aria-hidden/>{label}
          </a>)}
        </div>)}
      </nav>

      <Presets key={linked ?? ''} clearDraft={()=>setDraft(undefined)}/>
    </aside>
  </div>
}

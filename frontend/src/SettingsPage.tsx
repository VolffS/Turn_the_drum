import React, { useEffect, useRef, useState } from 'react'
import { getServerCapabilities } from './storage/capabilities'
import SoundSettings from './SoundSettings'
import { ColorInput, Switch } from '@mantine/core'
import { IconPalette, IconPlus, IconCheck, IconWheel, IconMovie, IconSparkles,
  IconDice5, IconPhoto, IconBan, IconUpload, IconDownload, IconRefresh, IconX, IconMusic } from '@tabler/icons-react'
import { defaults, parseAppearance, prepareImage, useAppearance } from './appearance'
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
      setBusy(true)
      setError('')
      try {
        const free = 5 - useAppearance.getState()[center ? 'centers' : 'backgrounds'].length
        if (files.length > free) throw new Error('Свободных мест в галерее: ' + free + ' из 5. Выберите меньше файлов или удалите лишнее.')
        for (const file of files) {
          const data = await prepareImage(file, center)
          change(center ? { image:data, center:5 } : { photo:data, background:'custom' })
        }
      } catch (e) {
        setError(e instanceof Error && !(e instanceof DOMException) ? e.message : 'Не удалось прочитать изображение.')
      } finally { setBusy(false) }
    }}/>
    {error && <small role="alert">{error} <button onClick={() => setError('')}>Закрыть</button></small>}
  </>
}

function Gallery({ center = false }: { center?: boolean }) {
  const { theme, backgrounds, centers, change, remove } = useAppearance()
  const items = center ? centers : backgrounds
  const selected = center ? theme.center === 5 && theme.image : theme.background === 'custom' && theme.photo
  return <div className={s.gallery}>
    <small>{center ? 'Мои изображения' : 'Мои фоны'} · {items.length}/5</small>
    {items.length > 0 && <div className={s.thumbs} data-center={center}>
      {items.map((src,i) => {
        const name = (center ? 'Изображение ' : 'Фон ') + (i+1)
        return <div key={i}>
          <button aria-pressed={src === selected} aria-label={name} title={name}
            onClick={() => change(center ? {image:src,center:5} : {photo:src,background:'custom'})}>
            <img src={src} alt=""/>
            {src === selected && <IconCheck size={16}/>}
          </button>
          <button className={s.delete} title="Удалить" aria-label={'Удалить: '+name}
            onClick={() => remove(center,src)}><IconX size={14}/></button>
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

function Presets() {
  const { theme, change } = useAppearance()
  const input = useRef<HTMLInputElement>(null)
  const [message,setMessage] = useState('')
  function download() {
    const preset = { ...theme, photo:theme.background === 'custom' ? theme.photo : '',
      image:theme.center === 5 ? theme.image : '' }
    const url = URL.createObjectURL(new Blob([JSON.stringify(preset)], {type:'application/json'}))
    const link = document.createElement('a')
    link.download = 'turn-the-drum-theme.json'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <section className={s.presets}>
    <h3>Пресеты</h3>
    <select aria-label="Применить пресет" value="" onChange={event => {
      const night = event.target.value === 'stars'
      change({ ...defaults, photo:theme.photo, image:theme.image,
        ...(night ? {background:'stars' as const, accent:colors[5], center:1} : {}) })
      setMessage(night ? 'Применён «Космос»' : 'Применён «Классический»')
    }}>
      <option disabled value="">Выбрать оформление</option>
      <option value="plain">Классический</option><option value="stars">Космос</option>
    </select>
    <div>
      <button onClick={download}><IconDownload size={16}/>Экспорт</button>
      <button onClick={() => input.current?.click()}><IconUpload size={16}/>Импорт</button>
    </div>
    <input type="file" hidden ref={input} accept=".json" onChange={async event => {
      const file = event.target.files?.[0]
      event.target.value = ''
      if (!file) return
      try {
        if (file.size > 28000000) throw new Error()
        const preset = parseAppearance(await file.text())
        for (const src of [preset.image, preset.photo]) {
          if (!src) continue
          const img = new Image()
          img.src = src
          await img.decode()
          if (Math.max(img.width,img.height) > (src.startsWith('data:image/gif') ? 4096 : 1920)) throw new Error()
        }
        change(preset)
        setMessage('Оформление импортировано')
      } catch (e) { setMessage(e instanceof Error && e.message.startsWith('В галерее') ? e.message :
        'Не удалось прочитать пресет. Выберите JSON оформления Turn the Drum.') }
    }}/>
    <small>В файл входят только выбранные фон и изображение центра.</small>
    <small role="status">{message}</small>
  </section>
}

function StorageStatus() {
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (!document.querySelector('meta[name="drum-api"]')) return
    let active = true
    void getServerCapabilities().then(info => {
      if (!active) return
      if (!info) setStatus('Нет связи с сервером')
      else if (!info.storageAvailable) setStatus('Серверное хранение пока не подключено')
      else setStatus(info.access === 'denied' ? 'Нет доступа к серверным данным' : 'Серверное хранение доступно')
    })
    return () => { active = false }
  }, [])
  return status ? <div role="status">Данные хранятся в браузере.<br/><small>{status}</small></div> : null
}

export default function SettingsPage() {
  const { theme, change } = useAppearance()
  const [draft,setDraft] = useState<string>()
  return <div className={s.page}>
    <div>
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
        <div className={s.center}>
          <div className={s.sample}><CenterPreview/></div>
          <div><h3>Центр колеса</h3><CenterPicker/><small>PNG, JPEG, WebP или GIF до 10 МБ на файл</small></div>
        </div>
      </section>
      <SoundSettings/>
    </div>
    <aside className={s.aside}>
      <nav aria-label="Разделы настроек">
        <small>НАСТРОЙКИ</small>
        <a href="#appearance"><IconPalette size={18}/>Внешний вид</a>
        <a href="#wheel-style"><IconWheel size={18}/>Колесо</a>
        <a href="#sound"><IconMusic size={18}/>Звук</a>
      </nav>
      <StorageStatus/>
      <Presets/>
      <button className={s.clear} onClick={() => {setDraft(undefined);change({...defaults, photo:theme.photo, image:theme.image})}}>
        <IconRefresh size={16}/>Сбросить оформление</button>
    </aside>
  </div>
}

export function CenterPreview() {
  const { center, image } = useAppearance(state => state.theme)
  const Icon = icons[center]
  if (center === 4) return null
  return center === 5 ? <img src={image} alt=""/> : <Icon size="55%" stroke={1.6}/>
}

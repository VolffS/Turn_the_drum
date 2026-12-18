import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSound } from './wheelAudio'
import { IconDownload, IconUpload, IconRefresh } from '@tabler/icons-react'
import { defaults, useAppearance } from './appearance'
import { useTrack } from './audioLibrary'
import { storage } from './storage'
import { apply, appearanceDiffers, resolveTheme, capture, differs, download, unpack, type Preset } from './presets'
import s from './Appearance.module.css'

function builtin(value:string) {
  return value === 'stars' ? {...defaults,background:'stars' as const,accent:'#a07be9',center:1} : defaults
}

export default function Presets({clearDraft}:{clearDraft:()=>void}) {
  const [items,setItems] = useState<Preset[]>()
  const [selection,select] = useState('')
  const [name,setName] = useState('')
  const [changed,setChanged] = useState<Preset>()
  const [message,setMessage] = useState({text:'',error:false})
  function tell(text:string,error=false) { setMessage({text,error}) }
  const [busy,setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const theme = useAppearance(state => state.theme)
  const sound = useSound()
  const files = useTrack(state => state.files)
  const choices = useTrack(state => state.selected)
  const loading = useTrack(state => state.busy)
  const selected = items?.find(p => 'saved:'+p.name === selection)
  const canReset = useMemo(()=>Boolean(selection) &&
    appearanceDiffers(theme,selected?.theme ?? builtin(selection)),[theme,selection,selected])
  const disabled = busy || loading || !items

  useEffect(() => {
    let active = true
    storage.getSettings('presets').then(data => {
      if (active) setItems(data?.items ?? [])
    }).catch(() => { if (active) tell('Не удалось открыть пресеты.',true) })
    return () => {active=false}
  },[])

  useEffect(() => {
    if (!selected || disabled) return
    let active = true
    void differs(selected).then(different => {
      if (active) setChanged(different ? selected : undefined)
    }).catch(() => {
      if (active) { setChanged(undefined); tell('Не удалось сравнить настройки пресета.',true) }
    })
    return () => {active=false}
  },[selected,disabled,theme,sound,files,choices])

  useEffect(() => {
    if (!message.text || message.error || busy) return
    const timer = window.setTimeout(()=>setMessage({text:'',error:false}),3000)
    return () => window.clearTimeout(timer)
  },[message,busy])

  async function run(action:()=>Promise<string>) {
    if (disabled) return
    setBusy(true)
    tell('Подождите…')
    try { tell(await action()) }
    catch (error) { tell(error instanceof Error && error.message || 'Не удалось сохранить изменения.',true) }
    finally { setBusy(false) }
  }
  async function save(next:Preset[],chosen?:Preset) {
    await storage.saveSettings('presets',{items:next})
    setItems(next)
    select(chosen ? 'saved:'+chosen.name : '')
    setChanged(undefined)
    setName('')
  }
  function unique(base:string) {
    let value = base
    for (let n=2;items?.some(p=>p.name===value);n++) {
      const suffix = ' ('+n+')'
      value = base.slice(0,60-suffix.length)+suffix
    }
    return value
  }
  async function load(file:File) {
    const data = await unpack(file).catch(()=>{throw new Error('Проверьте файл .drum или JSON оформления.')})
    if (!data.preset) {
      useAppearance.getState().change(data.theme)
      select('')
      return 'Оформление импортировано'
    }
    const p = {...data.preset,name:unique(data.preset.name)}
    await apply(p,data)
    await save([...items!,p],p)
    return 'Импортирован и применён «'+p.name+'»'
  }

  function choose(value:string) {
    setChanged(undefined)
    setName('')
    select(value)
    if (!value) { tell(''); return }
    const preset = items?.find(p => 'saved:'+p.name === value)
    void run(async()=>{
      if (preset) {
        await apply(preset)
        return 'Применён «'+preset.name+'»'
      }
      const {theme,change} = useAppearance.getState()
      change({...builtin(value),photo:theme.photo,image:theme.image})
      return 'Оформление применено'
    })
  }

  return <>
  <section className={s.presets} aria-busy={busy}>
    <h3>Пресеты</h3>
    <select aria-label="Пресет" disabled={disabled} value={selection}
      onChange={e=>choose(e.target.value)}>
      <option value="">Текущие настройки</option>
      <optgroup label="Оформление">
        <option value="plain">Классический</option><option value="stars">Космос</option>
      </optgroup>
      {!!items?.length && <optgroup label="Мои пресеты">
        {items.map(p=><option key={p.name} value={'saved:'+p.name}>{p.name}</option>)}
      </optgroup>}
    </select>
    {selected && changed === selected && <button className={s.editPreset} disabled={disabled} onClick={()=>{
      if (!window.confirm('Заменить настройки пресета «'+selected.name+'» текущими?')) return
      void run(async()=>{
        const updated = await capture(selected.name)
        await save(items!.map(p=>p===selected ? updated : p),updated)
        return 'Обновлён «'+selected.name+'»'
      })
    }}>Изменить</button>}
    {selected && <button className={s.editPreset} disabled={disabled} onClick={()=> {
        if (window.confirm('Удалить пресет «'+selected.name+'»? Файлы останутся в медиатеке.'))
          void run(async()=>{ await save(items!.filter(p=>p!==selected)); return 'Пресет удалён' })
      }}>Удалить</button>}
    {(!selected || changed === selected) && <form onSubmit={e=>{
      e.preventDefault()
      void run(async()=>{
        const title = name.trim()
        if (!title) return 'Введите название'
        if (items!.some(p=>p.name===title)) throw new Error('Это название уже занято. Введите другое.')
        const p = await capture(title)
        await save([...items!,p],p)
        return 'Сохранён «'+title+'»'
      })
    }}>
      <input type="text" aria-label="Название пресета" placeholder="Название нового пресета" value={name}
        maxLength={60} disabled={disabled} onChange={e=>setName(e.target.value)}/>
      <button disabled={disabled || !name.trim()}>Сохранить как новый пресет</button>
    </form>}
    <div className={s.transfer}>
      <button disabled={disabled} onClick={()=>run(async()=>{
        const p = selected ?? await capture('Мой пресет')
        await download(p)
        return 'Экспортирован «'+p.name+'»'
      })}><IconDownload size={16}/>Экспорт</button>
      <button disabled={disabled} onClick={()=>input.current?.click()}><IconUpload size={16}/>Импорт</button>
    </div>
    <input type="file" hidden ref={input} accept=".drum,.json" onChange={e=>{
      const file = e.target.files?.[0]
      e.target.value=''
      if (file) void run(()=>load(file))
    }}/>
    {message.text && <small className={s.notice} role={message.error ? 'alert' : 'status'}>
      {message.text}
    </small>}
    <small>Экспорт {selected ? 'выбранного пресета' : 'текущих настроек'} с изображениями и звуками. Импорт сразу применяет настройки.</small>
  </section>
  <button className={s.clear} disabled={disabled || !canReset} onClick={()=>run(async()=>{
    const target = selected ? resolveTheme(selected) : builtin(selection)
    clearDraft()
    useAppearance.getState().change({...target,photo:target.photo || theme.photo,image:target.image || theme.image})
    return 'Оформление восстановлено'
  })}>
    <IconRefresh size={16}/>Сбросить оформление
  </button>
  </>
}

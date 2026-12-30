import { useRef, useState } from 'react'
import { IconMovie, IconSparkles, IconDice5, IconPhoto, IconBan, IconPlus, IconCheck, IconX } from '@tabler/icons-react'
import { prepareImage, useAppearance } from './appearance'
import { confirmRemoval } from './presets'
import { checkAddition, imageBytes } from './storage/quota'
import s from './Appearance.module.css'

export const icons = [IconMovie, IconSparkles, IconDice5, IconPhoto, IconBan, IconPhoto]
const names = ['Кино','Искры','Кубик','Пейзаж','Без изображения','Своё изображение']

export function Upload({ center = false, pointer = false }: { center?: boolean; pointer?:boolean }) {
  const { change } = useAppearance()
  const input = useRef<HTMLInputElement>(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  return <>
    <button className={s.upload} disabled={busy} onClick={() => input.current?.click()}>
      <IconPlus size={center || pointer ? 20 : 34}/>{busy ? 'Загрузка…' : pointer ? 'Загрузить картинку' : center ? 'Своё изображение' : 'Загрузить фон'}
    </button>
    <input ref={input} hidden type="file" multiple={!pointer} accept="image/png,image/jpeg,image/webp,image/gif" onChange={async event => {
      const files = Array.from(event.target.files ?? [])
      event.target.value = ''
      if (!files.length) return
      useAppearance.setState(state=>({pendingUploads:state.pendingUploads+1}))
      setBusy(true)
      setError('')
      try {
        if (pointer) {
          const pointerImage = await prepareImage(files[0],false)
          change({pointer:'custom',pointerImage})
          return
        }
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

export function Gallery({ center = false }: { center?: boolean }) {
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

export function CenterPreview() {
  const { center, image } = useAppearance(state => state.theme)
  const Icon = icons[center]
  if (center === 4) return null
  return center === 5 ? <img src={image} alt=""/> : <Icon size="55%" stroke={1.6}/>
}

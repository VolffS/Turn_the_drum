import { NativeSelect } from '@mantine/core'
import { useState } from 'react'
import { IconPlayerPlayFilled, IconSparkles } from '@tabler/icons-react'
import EffectPreview from './EffectPreview'
import { useAppearance } from './appearance'
import { effectLevels, effectStyles } from './appearanceFormat'
import s from './Appearance.module.css'

const descriptions = {
  winEffect: {
    '':'Без анимации победы',
    premiere:'Золотые лучи и искры',
    neon:'Три волны от колеса и световые дуги',
    confetti:'Два залпа конфетти',
    minimal:'Мягкая подсветка победителя',
  },
  eliminationEffect: {
    '':'Без анимации выбывания',
    premiere:'Сектор рассыпается в пепел',
    neon:'Тонкие дуги за ободом и волны к центру',
    confetti:'Разлёт цветных осколков',
    minimal:'Плавное растворение сектора',
  },
}

const choices = [
  {value:'',label:'Без эффекта'},
  ...Object.entries(effectStyles).map(([value,label])=>({value,label})),
]

export default function EffectSettings() {
  const {theme,change} = useAppearance()
  const off = theme.effectLevel === 'off'
  const [preview,setPreview] = useState<'winEffect'|'eliminationEffect'>()
  const style = preview && theme[preview]
  return <>
    <h2 id="effects"><IconSparkles aria-hidden/>Эффекты</h2>
    <section className={s.panel} aria-labelledby="effects">
      <div className={s.effectLevel}>
        <h3 id="effect-level">Уровень эффектов</h3>
        <div role="radiogroup" aria-labelledby="effect-level">
          {(Object.keys(effectLevels) as (keyof typeof effectLevels)[]).map(level=>
            <label key={level}>
              <input type="radio" name="effect-level" checked={theme.effectLevel === level}
                onChange={()=>change({effectLevel:level})}/>
              {effectLevels[level]}
            </label>)}
        </div>
      </div>
      {(['winEffect','eliminationEffect'] as const).map(key=>
        <div className={s.effectStyle} key={key}>
          <div>
            <label htmlFor={key}>{key === 'winEffect' ? 'Победа' : 'Выбывание'}</label>
            <small id={key+'-description'}>{key === 'winEffect'
              ? descriptions.winEffect[theme.winEffect] : descriptions.eliminationEffect[theme.eliminationEffect]}</small>
          </div>
          <div className={s.effectControls}>
            <NativeSelect id={key} aria-describedby={key+'-description'} data={choices}
              disabled={off} value={theme[key]}
              onChange={event=>change({[key]:event.currentTarget.value})}/>
            <button type="button" disabled={off || !theme[key]} aria-haspopup="dialog"
              aria-label={key === 'winEffect' ? 'Предпросмотр победы' : 'Предпросмотр выбывания'}
              title="Предпросмотр" onClick={()=>setPreview(key)}>
              <IconPlayerPlayFilled size={17} aria-hidden/>
            </button>
          </div>
        </div>)}
      <div className={s.effectNote} role="status">
        {off ? 'Чтобы выбрать стили, включите эффекты.' : 'Предпросмотр на демоколесе не записывается в историю.'}
      </div>
    </section>
    {!off && style && <EffectPreview elimination={preview === 'eliminationEffect'} style={style}
      close={()=>setPreview(undefined)}/>}
  </>
}

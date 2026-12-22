import { IconAccessible } from '@tabler/icons-react'
import { Switch } from '@mantine/core'
import { create } from 'zustand'
import { getDevicePreferences, saveDevicePreferences } from './storage'
import s from './Appearance.module.css'

const sizes = [100, 115, 130] as const
type TextSize = typeof sizes[number]
type Preferences = {textSize:TextSize; highContrast:boolean}
const saved = getDevicePreferences()
const useAccessibility = create<Preferences & {warning:boolean}>(() => ({
  textSize:saved.textSize === 115 || saved.textSize === 130 ? saved.textSize : 100,
  highContrast:saved.highContrast === true,
  warning:false,
}))

export function applyAccessibility() {
  const {textSize,highContrast} = useAccessibility.getState()
  const root = document.documentElement
  root.style.fontSize = textSize + '%'
  root.style.setProperty('--text-scale', String(textSize / 100))
  root.toggleAttribute('data-high-contrast',highContrast)
}

function changeSettings(change:Partial<Preferences>) {
  useAccessibility.setState(change)
  applyAccessibility()
  const {textSize,highContrast} = useAccessibility.getState()
  try {
    saveDevicePreferences({...getDevicePreferences(), textSize,highContrast})
    useAccessibility.setState({warning:false})
  } catch {
    useAccessibility.setState({warning:true})
  }
}

export default function AccessibilitySettings() {
  const {textSize,highContrast,warning} = useAccessibility()
  return <>
    <h2 id="accessibility"><IconAccessible aria-hidden/>Доступность</h2>
    <section className={s.panel}>
      <div className={s.row}>
        <label htmlFor="high-contrast">Повышенная контрастность</label>
        <Switch id="high-contrast" color="var(--accent)" checked={highContrast}
          aria-describedby="contrast-note"
          onChange={event=>changeSettings({highContrast:event.currentTarget.checked})}/>
        <small id="contrast-note" className={s.contrastNote}>Затемняет фон и выделяет текст, границы и выбранные элементы. Цвета секторов сохраняются.</small>
      </div>
      <div className={s.row}>
        <div>
          <div id="text-size-label">Размер текста</div>
          <small id="text-size-note">Только в этом браузере. Подписи на колесе не меняются.</small>
        </div>
        <div className={s.textSizes} role="radiogroup" aria-labelledby="text-size-label" aria-describedby="text-size-note">
          {sizes.map(value => <label key={value}>
            <input type="radio" name="text-size" value={value} checked={value === textSize}
              onChange={() => changeSettings({textSize:value})}/>
            <span>{value}%</span>
          </label>)}
        </div>
      </div>
      {warning && <div className={s.row} role="alert">Настройки доступности не сохранены и действуют до перезагрузки.</div>}
    </section>
  </>
}

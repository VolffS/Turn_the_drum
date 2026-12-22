import { Switch } from '@mantine/core'
import { create } from 'zustand'
import { getDevicePreferences, saveDevicePreferences } from './storage'
import s from './Appearance.module.css'

const saved = getDevicePreferences().wheelControls
export const useWheelControls = create(() => ({
  center:saved?.center !== false,
  volume:saved?.volume === true,
  warning:'',
}))

type Control = 'center' | 'volume'

function setVisible(control:Control, visible:boolean) {
  const {center,volume} = useWheelControls.getState()
  const wheelControls = {center,volume,[control]:visible}
  try {
    saveDevicePreferences({...getDevicePreferences(),wheelControls})
    useWheelControls.setState({...wheelControls,warning:''})
  } catch {
    useWheelControls.setState({...wheelControls,warning:control})
  }
}

export function WheelControlSwitch({control}:{control:Control}) {
  const checked = useWheelControls(state=>state[control])
  const warning = useWheelControls(state=>state.warning === control)
  const id = 'show-wheel-'+control
  return <div className={s.row}>
    <label htmlFor={id}>{control === 'center'
      ? 'Показывать выбор центра на экране колеса'
      : 'Показывать регуляторы громкости на экране колеса'}</label>
    <Switch id={id} color="var(--accent)" checked={checked}
      onChange={event=>setVisible(control,event.currentTarget.checked)}/>
    {warning && <small role="alert">Настройка действует только в этой вкладке.</small>}
  </div>
}

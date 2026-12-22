import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Button, Modal } from '@mantine/core'
import { IconMovie, IconRefresh } from '@tabler/icons-react'
import { useAppearance } from './appearance'
import { effectStyles, type EffectStyle } from './appearanceFormat'
import { palette } from './films'
import { layout } from './spin'
import { sectorTransition } from './sectorTransition'
import WheelDisc, { type WheelState } from './WheelDisc'
import wheel from './App.module.css'
import s from './Appearance.module.css'

const films = ['Орбита','Комета','Маяк','Прилив','Север','Рассвет','Оазис','Зенит'].map((title,i) =>
  ({ id:'demo-'+i, title, color:palette[i], enabled:true, weight:1 }))
const sectors = layout(films,false,0)
const remaining = layout(films.slice(1),false,0,true)
const preview = { sectors:remaining, transition:sectorTransition(sectors,remaining,0) }

function DemoWheel({ elimination }: { elimination:boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [shown,show] = useState(false)
  useEffect(() => {
    // Let the dialog open and the initial wheel render before the result.
    const timer = window.setTimeout(()=>show(true),350)
    return ()=>window.clearTimeout(timer)
  }, [])
  const pending = elimination && shown
  const spin:WheelState = {
    canvasRef, films, sectors, settled:0, pointed:sectors[0], running:false,
    winner:shown ? sectors[0] : undefined, confirmed:false, draw:undefined,
    elimination, mode:elimination ? 'elimination' : 'normal', pending,
    finished:false, removed:[], automatic:false, pause:0, preview:pending ? preview : undefined,
  }
  return <WheelDisc spin={spin} center={<IconMovie size="55%" aria-hidden/>}
    result={<section className={wheel.winner}>
      <div>
        <div className={elimination ? wheel.outLabel : wheel.caption}>{elimination ? 'Выбывает' : 'Победитель'}</div>
        <h2>{films[0].title}</h2>
      </div>
    </section>}/>
}

export default function EffectPreview({ elimination, style, close }: {
  elimination:boolean
  style:Exclude<EffectStyle,''>
  close:()=>void
}) {
  const [play,setPlay] = useState(0)
  const accent = useAppearance(state=>state.theme.accent)
  const title = (elimination ? 'Выбывание' : 'Победа')+' · '+effectStyles[style]
  return <Modal opened centered size={540} onClose={close} title={title}
    closeButtonProps={{'aria-label':'Закрыть предпросмотр'}}>
    <div className={s.demo} style={{'--accent':accent} as CSSProperties}>
      <DemoWheel key={play} elimination={elimination}/>
    </div>
    <Button fullWidth variant="light" leftSection={<IconRefresh size={18} aria-hidden/>}
      onClick={()=>setPlay(n=>n+1)}>Повторить</Button>
  </Modal>
}

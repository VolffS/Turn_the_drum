import { confirmRemoval } from './presets'
import { WheelControlSwitch } from './WheelControls'
import React, { useEffect, useRef } from 'react'
import { Switch } from '@mantine/core'
import { IconPlayerPlayFilled, IconPlayerStopFilled, IconTrash, IconUpload, IconChevronRight, IconCheck, IconRestore } from '@tabler/icons-react'
import { changeSound, previewTrack, stopPreview, useSound, useSoundWarning } from './wheelAudio'
import { addTracks, selectTrack, removeTrack, useTrack, type Channel } from './audioLibrary'
import { useAppearance } from './appearance'
import s from './Appearance.module.css'

export const volumeLabels = {
  volume:'Общая громкость', music:'Музыка вращения',
  mechanics:'Щелчки секторов', victory:'Сигнал победы',
}

export function Volume({ channel }: { channel: keyof typeof volumeLabels }) {
  const value = useSound(state => state[channel])
  return <div className={s.volume}>
    <input type="range" min={0} max={100} aria-label={volumeLabels[channel]} aria-valuetext={value+'%'} id={'sound-'+channel} value={value}
      onChange={event => changeSound({[channel]:event.currentTarget.valueAsNumber})}/>
    <output htmlFor={'sound-'+channel}>{value}%</output>
  </div>
}

function ClickOffset() {
  const ms = useSound(state => state.clickOffset)
  const value = (ms > 0 ? '+' : '') + ms + ' мс'
  return <div className={s.audioLevel}>
    <label htmlFor="click-offset">Коррекция щелчков</label>
    <div className={s.offset}>
      <div className={s.audioLevel}>
        <output htmlFor="click-offset">{value}</output>
        <button type="button" aria-label="Сбросить коррекцию щелчков" title="Сбросить до 0 мс"
          disabled={ms === 0} onClick={() => changeSound({clickOffset:0})}><IconRestore size={16}/></button>
      </div>
      <input id="click-offset" type="range" min={-200} max={200} step={5} value={ms}
        aria-valuetext={ms ? Math.abs(ms) + ' мс ' + (ms < 0 ? 'раньше' : 'позже') : 'Без коррекции'}
        onChange={event => changeSound({clickOffset:event.currentTarget.valueAsNumber})}/>
      <small><span>Раньше</span><span>Позже</span></small>
    </div>
  </div>
}

function Library({ channel }: { channel: Channel }) {
  const state = useTrack()
  const { files } = state
  const selected = state.selected[channel]
  const sound = useSound()
  const input = useRef<HTMLInputElement>(null)
  const fallback = channel === 'music' ? 'Без музыки' : 'Стандартный звук'
  const name = files[selected]?.name ?? fallback
  const silent = sound.muted || !sound.volume || !sound[channel]
  function select(index: number) {
    stopPreview()
    selectTrack(channel,index)
  }
  return <details className={s.music} onToggle={event => {
    if (!event.currentTarget.open && state.preview.startsWith(channel)) stopPreview()
  }}>
    <summary>
      <span>{volumeLabels[channel]}<small title={name}>{name}</small></span>
      <small>{files.length}</small>
      <IconChevronRight size={18} aria-hidden/>
    </summary>
    <div className={s.audioBody}>
      <div className={s.audioLevel}><label htmlFor={'sound-'+channel}>Громкость</label><Volume channel={channel}/></div>
      {channel === 'mechanics' && <ClickOffset/>}
      {silent && <small>{sound.muted ? 'Звук выключен.' : 'Для прослушивания увеличьте громкость.'}</small>}
      <button className={s.pick} disabled={state.busy} aria-pressed={selected === -1} onClick={() => select(-1)}>
        <span>{fallback}</span>{selected === -1 && <IconCheck size={16}/>}
      </button>
      {files.map((file,i) => {
        const playing = state.preview === channel+i
        return <div className={s.audioFile} key={i}>
          <button className={s.pick} title={file.name} disabled={state.busy} aria-pressed={selected === i} onClick={() => select(i)}>
            <span>{file.name}</span>{selected === i && <IconCheck size={16}/>}
          </button>
          <button disabled={state.busy || (!playing && silent)} title={playing ? 'Остановить' : 'Прослушать'}
            aria-label={(playing ? 'Остановить ' : 'Прослушать ')+file.name}
            onClick={() => playing ? stopPreview() : previewTrack(channel,i)}>
            {playing ? <IconPlayerStopFilled size={15}/> : <IconPlayerPlayFilled size={15}/>}
          </button>
          <button disabled={state.busy} aria-label={'Удалить '+file.name} title="Удалить из общей аудиотеки"
            onClick={async () => {
              if (!await confirmRemoval({file})) return
              const index = useTrack.getState().files.indexOf(file)
              if (index < 0) return
              stopPreview()
              removeTrack(index)
            }}><IconTrash size={16}/></button>
        </div>
      })}
      <input type="file" multiple hidden ref={input} accept=".mp3,.wav,.ogg,.m4a,.aac,.flac"
        onChange={event => {
          const additions = Array.from(event.target.files ?? [])
          event.target.value = ''
          stopPreview()
          void addTracks(channel,additions)
        }}/>
      <button className={s.audioAdd} disabled={state.busy} onClick={() => input.current?.click()}>
        <IconUpload size={17}/>Добавить аудио
      </button>
      <small>Общая аудиотека для музыки, щелчков и победы. MP3, WAV, OGG, M4A, AAC или FLAC до 50 МБ на файл.
        {channel === 'mechanics' && ' Для щелчка используются до 180 мс записи после начальной тишины.'}</small>
    </div>
  </details>
}

export default function SoundSettings() {
  const muted = useSound(state => state.muted)
  const warning = [useTrack(state => state.warning), useSoundWarning()].filter(Boolean).join(' ')
  const accent = useAppearance(state => state.theme.accent)
  useEffect(() => () => stopPreview(), [])
  return <section className={s.panel}>
      <div className={s.row}>
        <label htmlFor="mute">Выключить звук</label>
        <Switch id="mute" color={accent} checked={muted}
          onChange={event => changeSound({muted:event.currentTarget.checked})}/>
      </div>
      <WheelControlSwitch control="volume"/>
      <div className={s.row}><label htmlFor="sound-volume">{volumeLabels.volume}</label><Volume channel="volume"/></div>
      <Library channel="music"/>
      <Library channel="mechanics"/>
      <Library channel="victory"/>
      {warning && <div className={s.row} role="alert">{warning}</div>}
    </section>
}

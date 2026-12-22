import { useEffect, useState } from 'react'
import { Button, Modal, Radio, Progress } from '@mantine/core'
import { useQuota, formatMB } from './storage/quota'
import { IconDatabase } from '@tabler/icons-react'
import { flushAppearance } from './appearance'
import { useTrack } from './audioLibrary'
import { flushPresets } from './presets'
import { storage, switchMode } from './storage'
import { getServerCapabilities, type ServerCapabilities } from './storage/capabilities'
import { useConnection } from './storage/server'
import s from './Appearance.module.css'

const shared = storage.context.mode === 'server'
const connected = !!document.querySelector('meta[name="drum-api"]')

export function StorageSettings() {
  const [info,setInfo] = useState<ServerCapabilities | null>()
  const [error,setError] = useState('')
  const [changing,setChanging] = useState(false)
  const pending = useConnection(state => state.pending)
  const busy = useTrack(state => state.busy)
  const { images, audio, limit, ready } = useQuota()
  const used = images + audio
  useEffect(() => {
    if (connected) void getServerCapabilities().then(setInfo)
  }, [])
  const available = info?.storageAvailable && info.access === 'shared'
  async function change(mode:'server'|'browser') {
    setChanging(true)
    try {
      await Promise.all([flushAppearance(),flushPresets()])
      if (useConnection.getState().pending || useConnection.getState().error) return
      switchMode(mode)
    } catch { setError('Браузер не смог запомнить выбор. Разрешите сохранение данных сайта.') }
    finally { setChanging(false) }
  }
  const locked = changing || busy || pending > 0
  return <>
    <h2 id="storage"><IconDatabase/>Хранилище</h2>
    <section className={s.panel} aria-label="Где хранить данные">
      <div className={s.quota}>
        <div><b>Медиатека</b><span>{ready ? formatMB(used) + ' из ' + formatMB(limit) : 'Загрузка…'}</span></div>
        <Progress aria-label="Заполнение медиатеки" value={Math.min(100,used / limit * 100)}
          color={used >= limit ? 'orange' : 'var(--accent)'} size="sm"/>
        {ready && <small>Изображения · {formatMB(images)}　Аудио · {formatMB(audio)}</small>}
        {ready && used >= limit && <small role="alert">Лимит исчерпан. Чтобы добавить файлы, освободите место.</small>}
      </div>
      <label className={s.option}>
        <Radio name="storage" checked={!shared} disabled={locked} aria-label="В этом браузере"
          onChange={() => void change('browser')}/>
        <span>В этом браузере<small>Список, настройки и медиа доступны только в этом профиле браузера.</small></span>
      </label>
      {connected && <label className={s.option}>
        <Radio name="storage" checked={shared} disabled={locked || !available} aria-label="На общем сервере"
          onChange={() => void change('server')}/>
        <span>На общем сервере<small>{available
          ? 'Изменения видны всем подключённым устройствам после обновления страницы.'
          : info === undefined ? 'Проверяем доступ…' : !info ? 'Нет связи с сервером.'
          : info.access === 'denied' ? 'Общий доступ закрыт на сервере.' : 'Серверное хранилище недоступно.'}</small></span>
      </label>}
      {connected && <div className={s.row}>
        <small role="status">{pending ? 'Сохраняем изменения…' :
          'При смене режима страница перезагрузится. Списки, настройки и файлы останутся в своих хранилищах.'}</small>
        {info === null && <Button variant="light" onClick={() => void getServerCapabilities().then(setInfo)}>Проверить связь</Button>}
      </div>}
      {error && <div className={s.row} role="alert">{error}</div>}
    </section>
  </>
}

export function StorageError() {
  const message = useConnection(state => state.error)
  const [error,setError] = useState('')
  async function retry() {
    const info = await getServerCapabilities()
    if (info?.storageAvailable && info.access === 'shared') location.reload()
    else setError('Подключение пока недоступно.')
  }
  function local() {
    try { switchMode('browser') }
    catch { setError('Браузер не смог сохранить выбор.') }
  }
  return <Modal opened={!!message} onClose={() => {}} withCloseButton={false} closeOnEscape={false}
    closeOnClickOutside={false} centered title="Общее хранилище недоступно">
    <p role="alert">{message}</p>
    <p>Оба действия перезагрузят страницу. Несохранённые изменения пропадут. Данные между режимами не переносятся.</p>
    <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
      {connected && <Button onClick={() => void retry()}>Подключиться снова</Button>}
      <Button variant="light" onClick={local}>Открыть локальные данные</Button>
    </div>
    {error && <p role="alert">{error}</p>}
  </Modal>
}

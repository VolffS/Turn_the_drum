import { useState } from 'react'
import { Button, Menu, Modal, NativeSelect, Radio, TextInput } from '@mantine/core'
import { storage } from './storage'
import { useAppearance } from './appearance'
import { useTrack } from './audioLibrary'
import { IconDownload, IconUpload, IconPalette, IconCopy, IconDots, IconPencil, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { searchKey } from './filmModel'
import { changeList, undoMs, useFilms, type ListAction } from './films'
import s from './App.module.css'

const titles = {
  preset:'Пресет списка', create:'Новый список', copy:'Дублировать список', rename:'Переименовать список', delete:'Удалить список',
}
type Dialog = Exclude<ListAction,'select'>

function downloadTitles(name:string, films:{title:string}[]) {
  const text = films.map(f => f.title).join('\r\n')
  const url = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = (name.replace(/[<>:"/\\|?*]/g,'_').replace(/[. ]+$/,'') || 'Список') + '.txt'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

export function ListPicker({ compact = false, locked = false, onImport }: {
  compact?:boolean; locked?:boolean; onImport?:()=>void
}) {
  const { lists, listId, busy, warning } = useFilms()
  const current = lists.find(item => item.id === listId)
  const [dialog,setDialog] = useState<Dialog>()
  const [exportScope,setExportScope] = useState<string>()
  const [name,setName] = useState('')
  const [choices,setChoices] = useState<string[]>()
  const [error,setError] = useState('')
  const [preset,setPreset] = useState('')
  const loading = useTrack(state=>state.busy)
  const uploading = useAppearance(state=>state.pendingUploads > 0)
  if (!current) return null
  const activeFilms = compact ? [] : current.films.filter(film=>film.enabled)
  const exportList = () => {
    if (activeFilms.length === current.films.length) downloadTitles(current.name,current.films)
    else setExportScope('all')
  }
  const blocked = locked || uploading || loading || busy || !!warning
  const duplicate = lists.some(item => (dialog !== 'rename' || item.id !== listId) &&
    searchKey(item.name) === searchKey(name))
  const deleting = dialog === 'delete'
  function open(action: Dialog) {
    if (action === 'preset') {
      setPreset(current!.preset ?? '')
      setChoices(undefined)
      setError('')
      void storage.getSettings('presets',{readonly:true}).then(data=>{
        setChoices(data?.items.map(item=>item.name) ?? [])
      }).catch(()=>setError('Не удалось загрузить пресеты. Попробуйте ещё раз.'))
    }
    setName(action === 'copy' ? current!.name+' — копия' : action === 'rename' ? current!.name : '')
    setDialog(action)
  }
  return <div className={compact ? s.quickList : s.listBar}>
    <NativeSelect aria-label="Активный список" value={listId} disabled={blocked}
      title={uploading ? 'Дождитесь загрузки изображения' : locked ? 'Завершите или сбросьте игру для смены списка' : current.name}
      data={lists.map(item => ({ value:item.id, label:item.name+' · '+item.films.length }))}
      onChange={event => {
        const id = event.currentTarget.value
        void changeList('select',id)
      }}/>
    {compact && <small role="status" title={current.preset || 'Глобальные настройки'}>
      {current.preset ? 'Пресет · '+current.preset : 'Глобальное оформление и звук'}
    </small>}
    {!compact && <>
      <button className={s.batch} disabled={blocked} onClick={()=>open('create')} aria-label="Новый список">
        <IconPlus size={18}/><span>Новый список</span>
      </button>
      <button className={s.transfer} disabled={blocked} onClick={onImport}
        aria-label="Импорт из TXT" title="Импорт из TXT"><IconUpload size={19} aria-hidden/></button>
      <button className={s.transfer} disabled={blocked || !current.films.length} onClick={exportList}
        aria-label="Экспорт в TXT" title="Экспорт в TXT"><IconDownload size={19} aria-hidden/></button>
      <Menu position="bottom-end">
        <Menu.Target><button aria-label="Управление списком" disabled={blocked}><IconDots/></button></Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPalette size={17}/>} onClick={()=>open('preset')}>
            Пресет списка
            <small className={s.presetName}>{current.preset || 'Глобальные настройки'}</small>
          </Menu.Item>
          <Menu.Item leftSection={<IconPencil size={17}/>} onClick={()=>open('rename')}>Переименовать</Menu.Item>
          <Menu.Item leftSection={<IconCopy size={17}/>} onClick={()=>open('copy')}>Дублировать</Menu.Item>
          <Menu.Divider/>
          <Menu.Item leftSection={<IconUpload size={17}/>} onClick={onImport}>Импорт из TXT</Menu.Item>
          <Menu.Item leftSection={<IconDownload size={17}/>} disabled={!current.films.length}
            onClick={exportList}>Экспорт в TXT</Menu.Item>
          <Menu.Divider/>
          <Menu.Item color="red" disabled={lists.length === 1} leftSection={<IconTrash size={17}/>}
            onClick={()=>open('delete')}>Удалить список</Menu.Item>
          {lists.length === 1 && <Menu.Label>Нужен хотя бы один список</Menu.Label>}
        </Menu.Dropdown>
      </Menu>
      {exportScope && <Modal opened centered title="Экспорт в TXT" onClose={()=>setExportScope(undefined)}
        closeButtonProps={{'aria-label':'Закрыть'}}>
        <Radio.Group label="Кого включить в файл?" value={exportScope} onChange={setExportScope}>
          <Radio mt="sm" value="all" label={'Весь список · '+current.films.length}/>
          <Radio mt="sm" value="active" label={'Только участники в колесе · '+activeFilms.length}
            disabled={!activeFilms.length} description={!activeFilms.length ? 'Все участники исключены' : undefined}/>
        </Radio.Group>
        <div className={s.listActions}>
          <Button variant="default" onClick={()=>setExportScope(undefined)}>Отмена</Button>
          <Button onClick={()=>{
            downloadTitles(current.name,exportScope === 'active' ? activeFilms : current.films)
            setExportScope(undefined)
          }}>Скачать TXT</Button>
        </div>
      </Modal>}
      {dialog && <Modal opened centered title={titles[dialog]} onClose={()=>setDialog(undefined)}
        closeButtonProps={{'aria-label':'Закрыть'}}>
        <form onSubmit={event=>{
          event.preventDefault()
          if (dialog === 'preset' ? !choices : !deleting && (!name.trim() || duplicate)) return
          void changeList(dialog,dialog === 'preset' ? preset : name)
          setDialog(undefined)
        }}>
          {dialog === 'preset' ? <NativeSelect data-autofocus label={'Оформление и звук · '+current.name}
            description={!choices ? 'Загрузка пресетов…' : choices.length
              ? 'Изменения пресета применяются ко всем связанным спискам.'
              : 'Сохраните свой первый пресет в разделе «Настройки».'}
            error={error || undefined} value={preset} disabled={!choices}
            onChange={event=>setPreset(event.currentTarget.value)}>
            <option value="">Глобальные настройки</option>
            {preset && !choices?.includes(preset) && <option disabled value={preset}>{preset} (недоступен)</option>}
            {choices?.map(item=><option key={item} value={item}>{item}</option>)}
          </NativeSelect> : deleting ? <p style={{overflowWrap:'anywhere'}}>Удалить «{current.name}» и все записи в нём ({current.films.length})? Отменить это действие нельзя.</p> :
            <TextInput data-autofocus required label="Название списка" value={name}
              error={duplicate ? 'Такой список уже существует' : undefined}
              onChange={event=>setName(event.currentTarget.value)}/>}
          <div className={s.listActions}>
            <Button data-autofocus={deleting || undefined} variant="default" onClick={()=>setDialog(undefined)}>Отмена</Button>
            <Button type="submit" color={deleting ? 'red' : undefined} disabled={dialog === 'preset' ? !choices || preset === (current.preset ?? '') : !deleting && (!name.trim() || duplicate)}>
              {deleting ? 'Удалить' : dialog === 'rename' || dialog === 'preset' ? 'Сохранить' : 'Создать'}
            </Button>
          </div>
        </form>
      </Modal>}
    </>}
  </div>
}

export function UndoNotice() {
  const { deleted, undo, dismiss, films } = useFilms()
  if (!deleted) return null
  const title = deleted.film.title
  const duplicate = films.some(f => searchKey(f.title) === searchKey(title))
  return <div className={s.undo} key={deleted.expires}>
    <span role="status" title={title}>{duplicate ? 'Такая запись уже есть в списке' : 'Участник «'+title+'» удалён'}</span>
    <button disabled={duplicate} onClick={undo}>Отменить</button>
    <button aria-label="Закрыть уведомление" onClick={dismiss}><IconX size={18}/></button>
    <i aria-hidden style={{animationDuration:undoMs+'ms'}}/>
  </div>
}

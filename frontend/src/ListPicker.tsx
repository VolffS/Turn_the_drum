import { useState } from 'react'
import { Button, Menu, Modal, NativeSelect, TextInput } from '@mantine/core'
import { IconCopy, IconDots, IconPencil, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { changeList, searchKey, undoMs, useFilms, type ListAction } from './films'
import s from './App.module.css'

const titles = {
  create:'Новый список', copy:'Дублировать список', rename:'Переименовать список', delete:'Удалить список',
}
type Dialog = Exclude<ListAction,'select'>

export function ListPicker({ compact = false, locked = false }) {
  const { lists, listId, busy, warning } = useFilms()
  const current = lists.find(item => item.id === listId)
  const [dialog,setDialog] = useState<Dialog>()
  const [name,setName] = useState('')
  if (!current) return null
  const blocked = locked || busy || !!warning
  const duplicate = lists.some(item => (dialog !== 'rename' || item.id !== listId) &&
    searchKey(item.name) === searchKey(name))
  const deleting = dialog === 'delete'
  function open(action: Dialog) {
    setName(action === 'copy' ? current!.name+' — копия' : action === 'rename' ? current!.name : '')
    setDialog(action)
  }
  return <div className={compact ? s.quickList : s.listBar}>
    <NativeSelect aria-label="Активный список фильмов" value={listId} disabled={blocked}
      title={locked ? 'Завершите или сбросьте игру для смены списка' : current.name}
      data={lists.map(item => ({ value:item.id, label:item.name+' · '+item.films.length }))}
      onChange={event => void changeList('select',event.currentTarget.value)}/>
    {!compact && <>
      <button className={s.batch} disabled={blocked} onClick={()=>open('create')} aria-label="Новый список">
        <IconPlus size={18}/><span>Новый список</span>
      </button>
      <Menu position="bottom-end">
        <Menu.Target><button aria-label="Управление списком" disabled={blocked}><IconDots/></button></Menu.Target>
        <Menu.Dropdown>
          <Menu.Item leftSection={<IconPencil size={17}/>} onClick={()=>open('rename')}>Переименовать</Menu.Item>
          <Menu.Item leftSection={<IconCopy size={17}/>} onClick={()=>open('copy')}>Дублировать</Menu.Item>
          <Menu.Divider/>
          <Menu.Item color="red" disabled={lists.length === 1} leftSection={<IconTrash size={17}/>}
            onClick={()=>open('delete')}>Удалить список</Menu.Item>
          {lists.length === 1 && <Menu.Label>Нужен хотя бы один список</Menu.Label>}
        </Menu.Dropdown>
      </Menu>
      {dialog && <Modal opened centered title={titles[dialog]} onClose={()=>setDialog(undefined)}
        closeButtonProps={{'aria-label':'Закрыть'}}>
        <form onSubmit={event=>{
          event.preventDefault()
          if (!deleting && (!name.trim() || duplicate)) return
          void changeList(dialog,name)
          setDialog(undefined)
        }}>
          {deleting ? <p style={{overflowWrap:'anywhere'}}>Удалить «{current.name}» и все фильмы в нём ({current.films.length})? Отменить это действие нельзя.</p> :
            <TextInput data-autofocus required label="Название списка" value={name}
              error={duplicate ? 'Такой список уже существует' : undefined}
              onChange={event=>setName(event.currentTarget.value)}/>}
          <div className={s.listActions}>
            <Button data-autofocus={deleting || undefined} variant="default" onClick={()=>setDialog(undefined)}>Отмена</Button>
            <Button type="submit" color={deleting ? 'red' : undefined} disabled={!deleting && (!name.trim() || duplicate)}>
              {deleting ? 'Удалить' : dialog === 'rename' ? 'Сохранить' : 'Создать'}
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
    <span role="status" title={title}>{duplicate ? 'Фильм с таким названием уже есть' : 'Фильм «'+title+'» удалён'}</span>
    <button disabled={duplicate} onClick={undo}>Отменить</button>
    <button aria-label="Закрыть уведомление" onClick={dismiss}><IconX size={18}/></button>
    <i aria-hidden style={{animationDuration:undoMs+'ms'}}/>
  </div>
}

import { useRef, useState } from 'react'
import { Button, Modal, NativeSelect, Switch, Textarea, TextInput } from '@mantine/core'
import { IconPlus, IconSearch, IconTrash, IconX, IconList, IconPencil, IconUpload } from '@tabler/icons-react'
import { parseTitles, searchKey, distribution, type Film } from './filmModel'
import { changeList, useFilms } from './films'
import { useAppearance } from './appearance'
import FilmEditor from './FilmEditor'
import { ListPicker } from './ListPicker'
import s from './App.module.css'

export default function FilmList() {
  const { films, add, remove, update, weighted, setWeighted, lists, listId, busy } = useFilms()
  const { chances, accent } = useAppearance(state => state.theme)
  const [editing, setEditing] = useState<Film | null>(null)
  const { active, chance } = distribution(films, weighted)
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [batch, setBatch] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [choosing,setChoosing] = useState(false)
  const [dragging,setDragging] = useState(false)
  const [reading,setReading] = useState(false)
  const readId = useRef(0)
  const [fileName,setFileName] = useState('')
  const [fileError,setFileError] = useState('')
  const [createNew,setCreateNew] = useState(false)
  const [listName,setListName] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const filter = searchKey(query)
  const visible = filter ? films.filter(f => searchKey(f.title).includes(filter)) : films
  const { titles, duplicates } = parseTitles(batch ?? '', createNew ? [] : films)
  const duplicateName = createNew && lists.some(item=>searchKey(item.name) === searchKey(listName))

  function closeBatch() {
    readId.current++
    setReading(false)
    setChoosing(false)
    setDragging(false)
    setFileError('')
    setBatch(null)
    setFileName('')
    setCreateNew(false)
  }

  async function importFile(files:FileList) {
    if (reading) return
    if (files.length !== 1) {
      setFileError('Выберите один TXT-файл.')
      return
    }
    const file = files[0]
    setFileError('')
    if (!/\.txt$/i.test(file.name)) {
      setFileError('Выберите текстовый файл с расширением .txt.')
      return
    }
    const id = ++readId.current
    setReading(true)
    try {
      const text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      if (id !== readId.current) return
      if (text.includes('\0')) throw new Error()
      if (!text.trim()) {
        setFileError('Файл пуст. Укажите хотя бы одно название.')
        return
      }
      setFileName(file.name)
      setChoosing(false)
      setListName(file.name.slice(0,-4))
      setBatch(text)
    } catch {
      if (id === readId.current) setFileError('Не удалось прочитать файл. Сохраните его как TXT в кодировке UTF-8.')
    } finally {
      if (id === readId.current) setReading(false)
    }
  }

  function submit(text: string) {
    if (!add(text)) {
      setError(text.trim() ? 'Такая запись уже есть в списке' : 'Введите название')
      input.current?.focus()
      return
    }
    setError('')
    if (batch === null) setTitle('')
    closeBatch()
    setQuery('')
    requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true })
      if (list.current) list.current.scrollTop = list.current.scrollHeight
    })
  }

  return <section className={s.library} aria-label="Управление участниками">
    <ListPicker onImport={()=>setChoosing(true)}/>
    <div className={s.tools}>
      <form onSubmit={event => { event.preventDefault(); submit(title) }}>
        <TextInput ref={input} value={title} placeholder="Название" aria-label="Название"
          aria-required="true" size="md" error={error || undefined}
          onChange={event => { setTitle(event.target.value); setError('') }}
          onPaste={event => {
            const text = event.clipboardData.getData('text')
            if (/[\r\n]/.test(text.trim())) {
              event.preventDefault()
              setBatch(text)
            }
          }}/>
        <Button type="submit" className={s.primary} leftSection={<IconPlus size={19}/>} size="md">Добавить</Button>
        <button type="button" className={s.batch} onClick={() => setBatch('')}><IconList size={19}/>Списком</button>
      </form>
      <TextInput ref={search} value={query} onChange={event => setQuery(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') setQuery('') }}
        leftSection={<IconSearch size={18}/>} placeholder="Поиск по списку" aria-label="Поиск по списку" size="md"
        rightSection={query && <button aria-label="Очистить поиск" onClick={() => {
          setQuery(''); search.current?.focus()
        }}><IconX size={17}/></button>}/>
    </div>
    <div className={s.summary}>
      <div role="status">
        {filter ? 'Найдено ' + visible.length + ' из ' + films.length : 'Всего участников · ' + films.length}
        {'　В колесе · ' + active.length}
      </div>
      {chances && <Switch label="Учитывать веса" color={accent} checked={weighted} onChange={event => setWeighted(event.currentTarget.checked)}/>}
    </div>
    {editing && <FilmEditor film={editing} close={() => setEditing(null)}/>}
    {visible.length ? <ol ref={list} className={s.rows}>
      {visible.map((film,i) => {
        const {id,title,color,weight,enabled} = film
        return <li className={s.row} key={id} data-off={!enabled}>
        <small>{String(i+1).padStart(2,'0')}</small><i style={{background:color}}/>
        <div className={s.title} title={title}>{title}</div>
        {chances && <span className={s.weight} title={String(weight)}>Вес · {String(weight).replace('.', ',')}</span>}
        <b className={s.chance} style={chances ? undefined : {marginLeft:'auto'}}>{enabled ? (chances ? chance(film) : '') : 'Вне игры'}</b>
        <div className={s.toggle}>
          <Switch checked={enabled} aria-label={'Участие в игре для «'+title+'»'}
            title={enabled ? 'Временно исключить' : 'Вернуть в колесо'}
            onChange={() => update({...film, enabled: !enabled})}/>
        </div>
        <button className={s.pencil} title={chances ? 'Изменить название, вес и цвет' : 'Изменить название и цвет'}
          aria-label={'Изменить запись «'+title+'»'} onClick={() => setEditing(film)}>
          <IconPencil size={19}/>
        </button>
        <button className={s.remove} aria-label={'Удалить запись «'+title+'»'} onClick={event => {
          const row = event.currentTarget.closest('li')
          const next = row?.nextElementSibling ?? row?.previousElementSibling
          remove(id)
          const target = next?.querySelector('button') ?? (query ? search.current : input.current)
          target?.focus()
        }}><IconTrash size={19}/></button>
      </li>})}
    </ol> : <div className={s.empty}>
      {filter ? <IconSearch size={38}/> : <IconList size={40}/>}
      <h2>{filter ? 'Ничего не найдено' : 'Список пока пуст'}</h2>
      <p>{filter ? 'Измените запрос или очистите поиск.' : 'Введите название и нажмите Enter. Чтобы добавить несколько участников, вставьте список по одному в строке.'}</p>
    </div>}
    <Modal opened={choosing || batch !== null} onClose={closeBatch} centered title={choosing || fileName ? 'Импорт из TXT' : 'Добавить участников списком'}
      closeButtonProps={{'aria-label':'Закрыть'}} size="lg">
      {choosing ? <>
        <input hidden ref={fileInput} type="file" accept=".txt" onChange={event=>{
          const files = event.currentTarget.files
          if (files?.length) void importFile(files)
          event.currentTarget.value = ''
        }}/>
        <button type="button" className={s.dropZone} data-autofocus data-dragging={dragging}
          aria-busy={reading} onClick={()=>{if (!reading) fileInput.current?.click()}}
          onDragOver={event=>{event.preventDefault(); setDragging(true)}}
          onDragLeave={()=>setDragging(false)}
          onDrop={event=>{
            event.preventDefault()
            setDragging(false)
            void importFile(event.dataTransfer.files)
          }}>
          <IconUpload size={32} aria-hidden/>
          <strong>Перетащите сюда TXT-файл</strong>
          <span>Кодировка UTF-8, одно название в каждой строке</span>
          <b>{reading ? 'Читаем файл…' : 'Выбрать файл'}</b>
        </button>
        {fileError && <p role="alert">{fileError}</p>}
      </> : <>
      {fileName && <>
        <NativeSelect autoFocus label="Куда добавить участников" description={fileName} mb="sm"
          value={createNew ? 'new' : 'current'} onChange={event=>setCreateNew(event.currentTarget.value === 'new')}>
          <option value="current">Текущий список · {lists.find(item=>item.id === listId)?.name}</option>
          <option value="new">Новый список</option>
        </NativeSelect>
        {createNew && <TextInput label="Название нового списка" required mb="sm" value={listName}
          error={duplicateName ? 'Такой список уже существует' : !listName.trim() ? 'Введите название списка' : undefined}
          onChange={event=>setListName(event.currentTarget.value)}/>}
      </>}
      <Textarea data-autofocus label="По одному участнику в строке" value={batch ?? ''} minRows={6} autosize maxRows={10}
        placeholder={'Интерстеллар\nАтака титанов\nШерлок'} onChange={event => setBatch(event.target.value)}/>
      <p role="status">К добавлению · {titles.length}　Пропущено повторов · {duplicates}</p>
      {titles.length > 0 && <ol className={s.preview}>{titles.map(name => <li key={name}>{name}</li>)}</ol>}
      <Button fullWidth disabled={busy || !titles.length || (createNew && (!listName.trim() || duplicateName))}
        onClick={() => {
          if (createNew) void changeList('create',listName,titles)
          else submit(batch ?? '')
        }}>{createNew ? 'Создать список' : 'Добавить'} ({titles.length})</Button>
      </>}
    </Modal>
  </section>
}

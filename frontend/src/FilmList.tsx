import React, { useRef, useState } from 'react'
import { Button, Modal, Switch, Textarea, TextInput } from '@mantine/core'
import { IconMovie, IconPlus, IconSearch, IconTrash, IconX, IconList, IconPencil } from '@tabler/icons-react'
import { useFilms, parseTitles, searchKey, distribution, type Film } from './films'
import { useAppearance } from './appearance'
import FilmEditor from './FilmEditor'
import { ListPicker } from './ListPicker'
import s from './App.module.css'

export default function FilmList() {
  const { films, add, remove, update, weighted, setWeighted } = useFilms()
  const { chances, accent } = useAppearance(state => state.theme)
  const [editing, setEditing] = useState<Film | null>(null)
  const { active, chance } = distribution(films, weighted)
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [batch, setBatch] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const filter = searchKey(query)
  const visible = filter ? films.filter(f => searchKey(f.title).includes(filter)) : films
  const { titles, duplicates } = parseTitles(batch ?? '', films)

  function submit(text: string) {
    if (!add(text)) {
      setError(text.trim() ? 'Этот фильм уже есть в списке' : 'Введите название фильма')
      input.current?.focus()
      return
    }
    setError('')
    if (batch === null) setTitle('')
    setBatch(null)
    setQuery('')
    requestAnimationFrame(() => {
      input.current?.focus({ preventScroll: true })
      if (list.current) list.current.scrollTop = list.current.scrollHeight
    })
  }

  return <section className={s.library} aria-label="Управление фильмами">
    <ListPicker/>
    <div className={s.tools}>
      <form onSubmit={event => { event.preventDefault(); submit(title) }}>
        <TextInput ref={input} value={title} placeholder="Название фильма" aria-label="Название фильма"
          aria-required="true" size="md" error={error || undefined}
          onChange={event => { setTitle(event.target.value); setError('') }}
          onPaste={event => {
            const text = event.clipboardData.getData('text')
            if (/[\r\n]/.test(text.trim())) {
              event.preventDefault()
              setBatch(text)
            }
          }}/>
        <Button type="submit" className={s.primary} leftSection={<IconPlus size={19}/>} size="md">Добавить фильм</Button>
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
        {filter ? 'Найдено ' + visible.length + ' из ' + films.length : 'Всего фильмов · ' + films.length}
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
          <Switch checked={enabled} aria-label={'Участие фильма «'+title+'»'}
            title={enabled ? 'Временно исключить' : 'Вернуть в колесо'}
            onChange={() => update({...film, enabled: !enabled})}/>
        </div>
        <button className={s.pencil} title={chances ? 'Изменить название, вес и цвет' : 'Изменить название и цвет'}
          aria-label={'Изменить фильм «'+title+'»'} onClick={() => setEditing(film)}>
          <IconPencil size={19}/>
        </button>
        <button className={s.remove} aria-label={'Удалить фильм «'+title+'»'} onClick={event => {
          const row = event.currentTarget.closest('li')
          const next = row?.nextElementSibling ?? row?.previousElementSibling
          remove(id)
          const target = next?.querySelector('button') ?? (query ? search.current : input.current)
          target?.focus()
        }}><IconTrash size={19}/></button>
      </li>})}
    </ol> : <div className={s.empty}>
      {filter ? <IconSearch size={38}/> : <IconMovie size={40}/>}
      <h2>{filter ? 'Ничего не найдено' : 'Список пока пуст'}</h2>
      <p>{filter ? 'Попробуйте другое название или очистите поиск.' : 'Введите название и нажмите Enter или вставьте сразу несколько фильмов, по одному в строке.'}</p>
    </div>}
    <Modal opened={batch !== null} onClose={() => setBatch(null)} centered title="Добавить фильмы списком"
      closeButtonProps={{'aria-label':'Закрыть'}} size="lg">
      <Textarea data-autofocus label="По одному фильму в строке" value={batch ?? ''} minRows={6} autosize maxRows={10}
        placeholder={'Интерстеллар\nДюна\nНачало'} onChange={event => setBatch(event.target.value)}/>
      <p role="status">К добавлению · {titles.length}　Пропущено повторов · {duplicates}</p>
      {titles.length > 0 && <ol className={s.preview}>{titles.map(name => <li key={name}>{name}</li>)}</ol>}
      <Button fullWidth disabled={!titles.length} onClick={() => submit(batch ?? '')}>Добавить ({titles.length})</Button>
    </Modal>
  </section>
}

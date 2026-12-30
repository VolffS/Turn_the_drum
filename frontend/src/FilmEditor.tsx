import { useState } from 'react'
import { Button, ColorInput, Group, Modal, Stack, TextInput } from '@mantine/core'
import { palette, searchKey, type Film } from './filmModel'
import { useFilms } from './films'
import { useAppearance } from './appearance'

export default function FilmEditor({ film, close }: { film: Film; close: () => void }) {
  const { films, weighted, update } = useFilms()
  const chances = useAppearance(state => state.theme.chances)
  const [title, setTitle] = useState(film.title)
  const [weight, setWeight] = useState(String(film.weight).replace('.', ','))
  const [color, setColor] = useState(film.color)
  const key = searchKey(title)
  const titleError = !key ? 'Введите название' :
    films.some(f => f.id !== film.id && searchKey(f.title) === key) ? 'Такая запись уже есть в списке' : ''
  const value = Number(weight.trim().replace(',', '.'))
  const validWeight = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(weight.trim())
    && Number.isFinite(value) && value > 0
  const validColor = /^#[a-f0-9]{6}$/i.test(color)

  return <Modal opened onClose={close} title="Редактировать участника" centered
    closeButtonProps={{'aria-label':'Закрыть'}}>
    <form onSubmit={event => {
      event.preventDefault()
      if (titleError || !validWeight || !validColor) return
      update({ ...film, title, weight: value, color })
      close()
    }}>
      <Stack>
        <TextInput label="Название" data-autofocus value={title} aria-required="true"
          onChange={event => setTitle(event.target.value)} error={titleError || undefined}/>
        {chances && <TextInput label="Вес" inputMode="decimal" value={weight} aria-required="true"
          description={weighted ? 'Чем больше вес, тем выше шанс выбора.' :
            'Сейчас шансы равны. Чтобы применить веса, включите «Учитывать веса» над списком.'}
          onChange={event => setWeight(event.target.value)}
          error={!validWeight && 'Введите число больше нуля, например 1,5'}/>}
        <ColorInput label="Цвет сектора" format="hex" value={color} swatches={palette}
          popoverProps={{withinPortal:false}} onChange={setColor} fixOnBlur={false}
          error={!validColor && 'Выберите цвет или введите код вида #477de4'}/>
        <Group justify="flex-end" mt="sm">
          <Button type="button" variant="subtle" color="gray" onClick={close}>Отмена</Button>
          <Button type="submit" disabled={!!titleError || !validWeight || !validColor}>Сохранить</Button>
        </Group>
      </Stack>
    </form>
  </Modal>
}

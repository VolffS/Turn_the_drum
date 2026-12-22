import { distribution, type Film } from './films'

export const turn = Math.PI * 2


export function layout(films: Film[], weighted: boolean, split: number, elimination = false) {
  const { active, probability, chance } = distribution(films, weighted, elimination)
  if (!active.length) return []
  const largest = active.reduce((max, film) => Math.max(max, probability(film)), 0)
  // Разносим копии по кругу, сохраняя исходный номер и суммарный угол участника.
  const parts = active.flatMap((film, index) => {
    const p = probability(film)
    const count = active.length === 1 ? 1 : 1 + Math.round(split * p / largest)
    const label = chance(film)
    return Array.from({ length: count }, (_, part) => ({
      film, number: index + 1, chance: label, fraction: p / count,
      order: (part + index / active.length) / count,
    }))
  }).sort((a,b) => a.order - b.order)
  // В исходном положении середина первого сектора находится под указателем.
  const origin = -Math.PI / 2 - parts[0].fraction * Math.PI
  let end = origin
  return parts.map(({ film, number, chance, fraction }, index) => {
    const start = end
    end = index === parts.length - 1 ? origin + turn :
      Math.min(origin + turn, start + fraction * turn)
    return { film, number, start, end, chance }
  })
}

export type Sector = ReturnType<typeof layout>[number]

const pointer = -Math.PI / 2
const wrap = (angle: number) => ((angle % turn) + turn) % turn

function randomUnit() {
  const [a,b] = crypto.getRandomValues(new Uint32Array(2))
  return ((a >>> 11) * 2 ** 32 + b) / 2 ** 53
}

export function choose(films: Film[], weighted: boolean, elimination = false) {
  const { active, probability } = distribution(films, weighted, elimination)
  if (active.length < 2) return active[0]
  const sample = randomUnit()
  let cumulative = 0
  for (const film of active) {
    cumulative += probability(film)
    if (sample < cumulative) return film
  }
  return active[active.length - 1]
}

export function underPointer(sectors: Sector[], rotation: number) {
  if (!sectors.length) return undefined
  const origin = sectors[0].start
  const angle = origin + wrap(pointer - rotation - origin)
  let low = 0, high = sectors.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (angle < sectors[mid].end) high = mid
    else low = mid + 1
  }
  return sectors[low] ?? sectors[0]
}

export function randomInteger(min: number, max: number) {
  return min + Math.floor(randomUnit() * (max - min + 1))
}

export function destination(sector: Sector, from: number, seconds: number) {
  const inside = sector.start + (sector.end - sector.start) * (0.25 + 0.5 * randomUnit())
  const target = wrap(pointer - inside)
  const laps = Math.max(2, Math.round(seconds * 0.9))
  return { target, distance: laps * turn + wrap(target - from) }
}

// Интеграл скорости: плавный разгон, постоянный ход, длинное торможение.
export function travel(t: number) {
  const ramp = 0.1
  const brake = 0.44
  const length = brake - ramp / 2 + (1 - brake) / 3
  if (t < ramp) return t * t / (2 * ramp * length)
  if (t < brake) return (t - ramp / 2) / length
  return 1 - (1 - t) ** 3 / (3 * (1 - brake) ** 2 * length)
}



import { distribution, type Film } from './films'

export const turn = Math.PI * 2


export function layout(films: Film[], weighted: boolean) {
  const { active, probability, chance } = distribution(films, weighted)
  if (!active.length) return []
  // В исходном положении середина первого сектора находится под указателем.
  const origin = -Math.PI / 2 - probability(active[0]) * Math.PI
  let end = origin
  return active.map((film, index) => {
    const start = end
    end = index === active.length - 1 ? origin + turn :
      Math.min(origin + turn, start + probability(film) * turn)
    return { film, start, end, chance: chance(film) }
  })
}

export type Sector = ReturnType<typeof layout>[number]

export const seconds = 20
const pointer = -Math.PI / 2
const wrap = (angle: number) => ((angle % turn) + turn) % turn

function randomUnit() {
  const [a,b] = crypto.getRandomValues(new Uint32Array(2))
  return ((a >>> 11) * 2 ** 32 + b) / 2 ** 53
}

export function choose(films: Film[], weighted: boolean) {
  const { active, probability } = distribution(films, weighted)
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
  return sectors.find(s => angle < s.end) ?? sectors[0]
}

export function destination(sector: Sector, from: number) {
  const inside = sector.start + (sector.end - sector.start) * (0.25 + 0.5 * randomUnit())
  const target = wrap(pointer - inside)
  return { target, distance: 18 * turn + wrap(target - from) }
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



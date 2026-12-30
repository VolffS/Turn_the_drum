import { distribution, type Film } from './filmModel'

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
  // Оставляем место для округления углов даже у долей меньше точности Number.
  // Эта поправка относится только к отрисовке, не к выбору.
  const minSpan = 128 * Number.EPSILON
  const origin = -Math.PI / 2 - Math.max(minSpan, parts[0].fraction * turn) / 2
  let end = origin
  return parts.map(({ film, number, chance, fraction }, index) => {
    const start = end
    end = index === parts.length - 1 ? origin + turn :
      Math.min(origin + turn - (parts.length - index - 1) * minSpan,
        start + Math.max(minSpan, fraction * turn))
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

// Каждый положительный Number — целая значащая часть, умноженная на степень 2.
// Приводим веса к общей единице без потери даже самых малых значений.
function integerWeights(active: Film[]) {
  const view = new DataView(new ArrayBuffer(8))
  const implicit = 1n << 52n
  const parts = active.map(({ weight }) => {
    view.setFloat64(0, weight)
    const exponent = view.getUint16(0) >>> 4
    const fraction = view.getBigUint64(0) & (implicit - 1n)
    return { mantissa: exponent ? implicit + fraction : fraction, exponent: Math.max(1, exponent) }
  })
  const base = parts.reduce((min, p) => Math.min(min, p.exponent), parts[0].exponent)
  return parts.map(p => p.mantissa << BigInt(p.exponent - base))
}

function randomBelow(limit: bigint) {
  if (limit <= 0n) throw new RangeError('Пустой диапазон выбора')
  if (limit === 1n) return 0n
  const bits = (limit - 1n).toString(2).length
  const words = new Uint32Array(Math.ceil(bits / 32))
  const mask = (1n << BigInt(bits)) - 1n
  let value: bigint
  do {
    value = 0n
    for (const word of crypto.getRandomValues(words)) value = (value << 32n) | BigInt(word)
    value &= mask
  } while (value >= limit)
  return value
}

export function choose(films: Film[], weighted: boolean, elimination = false) {
  const active = films.filter(f => f.enabled)
  if (active.length < 2) return active[0]
  if (!weighted) return active[randomInteger(0, active.length - 1)]
  const weights = integerWeights(active)
  const total = weights.reduce((sum, weight) => sum + weight, 0n)
  // Сумма весов исключения (total - wᵢ) равна (n - 1) * total.
  let sample = randomBelow(elimination ? BigInt(active.length - 1) * total : total)
  for (const [i, weight] of weights.entries()) {
    sample -= elimination ? total - weight : weight
    if (sample < 0n) return active[i]
  }
  throw new Error('Некорректная сумма весов')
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
  return min + Number(randomBelow(BigInt(max - min + 1)))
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

// Идём от остановки назад, чтобы при прореживании сохранить последний переход.
// При обратном ходе под указателем следующей окажется правая граница сектора.
export function crossingTimes(sectors:Sector[], from:number, distance:number, durationMs:number) {
  const times:number[] = []
  if (sectors.length < 2 || distance <= 0) return times
  const minGapMs = 55
  let until = durationMs
  while (until > 0) {
    const position = distance * travel(until / durationMs)
    const rotation = from + position
    const sector = underPointer(sectors,rotation)!
    const crossing = position - wrap(sector.end - (pointer - rotation))
    if (crossing <= 0) break

    // Инвертируем ту же кривую, что использует отрисовка, с точностью до 0,01 мс.
    let low = 0, high = until
    while (high - low > 0.01) {
      const mid = (low + high) / 2
      if (distance * travel(mid / durationMs) < crossing) low = mid
      else high = mid
    }
    times.push(high)
    until = high - minGapMs
  }
  return times.reverse()
}

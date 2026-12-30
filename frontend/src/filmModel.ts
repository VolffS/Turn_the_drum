export type Film = { id: string; title: string; color: string; weight: number; enabled: boolean }
export const palette = ['#477de4','#8561d5','#cf5381','#e67443','#209b87','#349abe','#e8ac36','#829c47']
export const clean = (title: string) => title.trim().replace(/\s+/gu, ' ')
export const searchKey = (title: string) => clean(title).normalize().toLocaleLowerCase('ru')

export function parseTitles(text: string, films: Film[]) {
  const seen = new Set(films.map(film => searchKey(film.title)))
  const titles: string[] = []
  let duplicates = 0
  for (const line of text.split(/\r\n?|\n/)) {
    const title = clean(line)
    if (!title) continue
    const key = searchKey(title)
    if (seen.has(key)) duplicates++
    else {
      titles.push(title)
      seen.add(key)
    }
  }
  return { titles, duplicates }
}

const formatPercent = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 })

export function distribution(films: Film[], weighted: boolean, elimination = false) {
  const active = films.filter(f => f.enabled)
  // Масштабируем веса до суммирования, чтобы не переполнить Number.
  const max = weighted ? active.reduce((m, f) => Math.max(m, f.weight), 0) : 1
  const share = (film: Film) => weighted ? film.weight / max : 1
  const total = active.reduce((sum, film) => sum + share(film), 0)
  // Для доминирующего участника 1 - p может округлиться до нуля.
  const dominant = elimination && total < 2 ? active.find(f => share(f) === 1) : undefined
  const others = dominant ? active.reduce((sum, f) => f === dominant ? sum : sum + share(f), 0) : 0
  // Removing j with probability (1-p_j)/(n-1) leaves each survivor i with
  // conditional win chance p_i/(1-p_j). Summing over j != i gives p_i.
  const probability = (film: Film) => {
    if (!film.enabled || !total) return 0
    const p = share(film) / total
    if (!elimination || active.length < 2) return p
    return (film === dominant ? others / total : 1 - p) / (active.length - 1)
  }
  return {
    active,
    probability,
    chance(film: Film) {
      if (!film.enabled || !total) return '0%'
      const percent = 100 * probability(film)
      if (percent < 0.01) return '<0,01%'
      if (active.length > 1 && percent > 99.99) return '>99,99%'
      return formatPercent.format(percent) + '%'
    },
  }
}

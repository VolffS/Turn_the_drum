import { turn, underPointer, type Sector } from './spin'

// Match copies in circular order. When reweighting changes the number of
// copies, insert or remove a zero-width wedge instead of crossing edges.
export function sectorTransition(before:Sector[], after:Sector[], angle:number) {
  const hit = underPointer(before, angle)
  const positions = new Map<string, number[]>()
  after.forEach((s,i) => {
    const indices = positions.get(s.film.id) ?? []
    indices.push(i)
    positions.set(s.film.id, indices)
  })
  const tracks: { sector:Sector, from:number, to:number }[] = []
  let next = 0
  let offset = 0
  const insert = (sector:Sector) => tracks.push({sector,from:0,to:sector.end-sector.start})
  for (const sector of before) {
    if (sector === hit) {
      const joint = after[next]?.start ?? after[after.length-1].end
      offset = (sector.start + sector.end)/2 - joint
    }
    const index = positions.get(sector.film.id)?.find(i => i >= next)
    const from = sector.end - sector.start
    if (index === undefined) {
      tracks.push({sector,from,to:0})
      continue
    }
    while (next < index) insert(after[next++])
    const target = after[next++]
    tracks.push({sector:target,from,to:target.end-target.start})
  }
  while (next < after.length) insert(after[next++])
  const origin = before[0].start
  return {
    angle: ((angle + offset) % turn + turn) % turn,
    frame(progress:number) {
      let end = origin + (after[0].start + offset - origin) * progress
      return tracks.map(({sector,from,to}) => {
        const start = end
        end += from + (to-from)*progress
        return {...sector,start,end}
      })
    },
  }
}

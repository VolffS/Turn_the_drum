export const defaults = { muted: false, volume: 65, music: 85, mechanics: 0, victory: 0, clickOffset: 0 }
export type Levels = typeof defaults

export function parseClickOffset(ms:unknown) {
  return typeof ms === 'number' && Number.isInteger(ms) && Math.abs(ms) <= 200 && ms % 5 === 0 ? ms : 0
}

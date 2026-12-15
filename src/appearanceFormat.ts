export type Appearance = {
  accent: string
  background: 'plain' | 'stars' | 'custom'
  photo: string
  center: number
  image: string
  chances: boolean
  ticks: boolean
}

export const defaults: Appearance = {
  accent: '#397ff4', background: 'plain', photo: '', center: 0, image: '', chances: true, ticks: true,
}
export const validImage = (value: unknown) => typeof value === 'string' && (!value ||
  (value.length < 2100000 && /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(value)) ||
  (value.length <= 13981038 && /^data:image\/gif;base64,R0lGOD[ld]h[A-Za-z0-9+/]+=*$/.test(value)))

export function parseAppearance(text: string): Appearance {
  const { accent, background, photo, center, image, chances, ticks } = JSON.parse(text)
  if (typeof accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(accent) ||
      !['plain','stars','custom'].includes(background) || !validImage(photo) ||
      (background === 'custom' && !photo) || !validImage(image) ||
      !Number.isInteger(center) || center < 0 || center > 5 || (center === 5 && !image) ||
      typeof chances !== 'boolean' || typeof ticks !== 'boolean') throw new Error('Некорректный пресет')
  return { accent, background, photo, center, image, chances, ticks }
}

type Galleries = { backgrounds: string[]; centers: string[] }
export type Saved = Galleries & { theme: Appearance }

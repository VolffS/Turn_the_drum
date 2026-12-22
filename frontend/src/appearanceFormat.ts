export const effectStyles = {
  premiere:'Премьера', neon:'Неон', confetti:'Праздник', minimal:'Минимализм',
}
export const effectLevels = {
  off:'Выкл.', minimal:'Минимальные', moderate:'Умеренные', full:'Полные',
}
export type EffectStyle = keyof typeof effectStyles | ''
type Effects = {
  winEffect:EffectStyle
  eliminationEffect:EffectStyle
  effectLevel:keyof typeof effectLevels
}
const defaultEffects:Effects = {winEffect:'minimal',eliminationEffect:'minimal',effectLevel:'minimal'}

export function parseEffects(value:Partial<Record<keyof Effects, unknown>>):Effects {
  const {winEffect,effectLevel} = value
  const eliminationEffect = value.eliminationEffect === 'neonClassic' ? 'neon' : value.eliminationEffect
  if (winEffect === undefined && eliminationEffect === undefined && effectLevel === undefined)
    return {...defaultEffects}
  const valid = (style:unknown):style is EffectStyle =>
    typeof style === 'string' && (style === '' || Object.hasOwn(effectStyles,style))
  const validLevel = (level:unknown):level is Effects['effectLevel'] =>
    typeof level === 'string' && Object.hasOwn(effectLevels,level)
  if (!valid(winEffect) || !valid(eliminationEffect) || !validLevel(effectLevel))
    throw new Error('Некорректные настройки эффектов')
  return {winEffect,eliminationEffect,effectLevel}
}

export type PointerStyle = 'drop'|'lever'|'cat'|'custom'
const pointerDefaults = {pointer:'drop' as PointerStyle,pointerSize:100,pointerTip:true,pointerImage:''}

export function parsePointer(value:Partial<typeof pointerDefaults>) {
  const {pointer='drop',pointerSize=100,pointerTip=true,pointerImage=''} = value
  if (!['drop','lever','cat','custom'].includes(pointer) || !Number.isInteger(pointerSize) ||
      pointerSize < 50 || pointerSize > 150 || typeof pointerTip !== 'boolean' ||
      typeof pointerImage !== 'string' || (pointer === 'custom') !== !!pointerImage)
    throw new Error('Некорректный указатель')
  return {pointer,pointerSize,pointerTip,pointerImage}
}

export const rimStyles = ['ticks','lights','text','credits','off'] as const
export const separators = ['•','◆','★','|'] as const
export type RimStyle = typeof rimStyles[number]
export type RimSettings = {
  rim:RimStyle
  rimText:string
  rimSeparator:typeof separators[number]
  rotateText:boolean
}
export const rimDefaults:RimSettings = {rim:'ticks',rimText:'TURN THE DRUM',rimSeparator:'◆',rotateText:true}

export function parseRim(value:Partial<RimSettings> & {ticks:boolean}):RimSettings {
  const {rim=value.ticks ? 'ticks' : 'off',rimText=rimDefaults.rimText,
    rimSeparator=rimDefaults.rimSeparator,rotateText=true} = value
  if (!rimStyles.includes(rim) || typeof rimText !== 'string' || Array.from(rimText).length > 60 ||
      !separators.includes(rimSeparator) || typeof rotateText !== 'boolean')
    throw new Error('Некорректное оформление обода')
  return {rim,rimText,rimSeparator,rotateText}
}

export type Appearance = Effects & typeof pointerDefaults & RimSettings & {
  accent: string
  background: 'plain' | 'stars' | 'custom'
  photo: string
  center: number
  image: string
  chances: boolean
  ticks: boolean
}

export const defaults: Appearance = {
  ...pointerDefaults,
  ...rimDefaults,
  ...defaultEffects,
  accent: '#397ff4', background: 'plain', photo: '', center: 0, image: '', chances: true, ticks: true,
}
export const validImage = (value: unknown) => typeof value === 'string' && (!value ||
  (value.length < 2100000 && /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(value)) ||
  (value.length <= 13981038 && /^data:image\/gif;base64,R0lGOD[ld]h[A-Za-z0-9+/]+=*$/.test(value)))

export function parseAppearance(text: string): Appearance {
  const value = JSON.parse(text)
  const { accent, background, photo, center, image, chances, ticks } = value
  if (typeof accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(accent) ||
      !['plain','stars','custom'].includes(background) || !validImage(photo) ||
      (background === 'custom' && !photo) || !validImage(image) ||
      !Number.isInteger(center) || center < 0 || center > 5 || (center === 5 && !image) ||
      typeof chances !== 'boolean' || typeof ticks !== 'boolean') throw new Error('Некорректный пресет')
  const pointer = parsePointer(value)
  if (!validImage(pointer.pointerImage)) throw new Error('Некорректное изображение указателя')
  return { accent, background, photo, center, image, chances, ticks, ...parseEffects(value), ...pointer, ...parseRim(value) }
}

type Galleries = { backgrounds: string[]; centers: string[] }
export type Saved = Galleries & { theme: Appearance }

export type StoredTheme = Omit<Appearance,'photo'|'image'|'pointerImage'> & {
  photo:number; image:number; pointerImage?:number
}

// Pointer images can reference either gallery without copying media.
export function storeTheme({theme,centers,backgrounds}:Saved):StoredTheme {
  return {...theme,photo:backgrounds.indexOf(theme.photo),image:centers.indexOf(theme.image),
    pointerImage:[...centers,...backgrounds].indexOf(theme.pointerImage)}
}

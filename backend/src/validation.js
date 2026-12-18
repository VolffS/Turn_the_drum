export function requireValid(condition) {
  if (!condition) throw Object.assign(new Error('Invalid storage request'), { status: 400 })
}

const color = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
const text = value => typeof value === 'string' && value.trim().length > 0
const flag = value => typeof value === 'boolean'
const index = (value, limit) => Number.isInteger(value) && value >= -1 && value < limit
const unique = items => new Set(items.map(item => item.id)).size === items.length
const mediaId = value => typeof value === 'string' && /^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/.test(value)

export const groups = ['presets','catalog','spin','sound','appearance','audio','music','mechanics','victory']

export function media(group, value) {
  if (!value) return []
  if (group === 'appearance') return [...value.backgrounds, ...value.centers]
  if (['audio','music','mechanics','victory'].includes(group)) return value.files
  return []
}

export function validate(group, value) {
  requireValid(groups.includes(group) && value && typeof value === 'object' && !Array.isArray(value))
  if (group === 'presets') {
    requireValid(Array.isArray(value.items))
    const names = new Set()
    for (const item of value.items) {
      requireValid(item && text(item.name) && item.name.length <= 60 && !names.has(item.name))
      names.add(item.name)
      validate('spin',item.spin)
      validate('sound',item.sound)
      const t = item.theme
      const ref = id => typeof id === 'string' && (id === '' || /^[a-f0-9]{16}-[0-9]+$/.test(id))
      requireValid(t && color(t.accent) && flag(t.chances) && flag(t.ticks) &&
        ['plain','stars','custom'].includes(t.background) && index(t.center,6) && t.center >= 0 &&
        ref(t.photo) && ref(t.image) && Boolean(t.photo) === (t.background === 'custom') &&
        Boolean(t.image) === (t.center === 5) && item.audio &&
        ['music','mechanics','victory'].every(key => ref(item.audio[key])))
    }
  } else if (group === 'catalog') {
    const { lists, schemaVersion, activeListId } = value
    requireValid(schemaVersion === 1 && Array.isArray(lists) && lists.some(list => list.id === activeListId) && unique(lists))
    for (const list of lists) {
      requireValid(text(list.id) && text(list.name) && flag(list.weighted) && Number.isFinite(Date.parse(list.createdAt)) &&
        Number.isFinite(Date.parse(list.updatedAt)) && Array.isArray(list.films) && unique(list.films))
      for (const film of list.films) {
        requireValid(text(film.id) && text(film.title) && color(film.color) && flag(film.enabled) &&
          Number.isFinite(film.weight) && film.weight > 0)
      }
    }
  } else if (group === 'spin') {
    const { random, fixed, min, max, split } = value
    requireValid(flag(random) && [fixed,min,max].every(n => typeof n === 'string' && /^\d+$/.test(n) && +n >= 1 && +n <= 120) &&
      +min <= +max && Number.isInteger(split) && split >= 0 && split <= 9)
  } else if (group === 'sound') {
    requireValid(flag(value.muted) && ['volume','music','mechanics','victory'].every(key =>
      Number.isInteger(value[key]) && value[key] >= 0 && value[key] <= 100))
  } else if (group === 'appearance') {
    const { theme, backgrounds, centers } = value
    requireValid([backgrounds,centers].every(list => Array.isArray(list) && unique(list)))
    requireValid(theme && color(theme.accent) && flag(theme.chances) && flag(theme.ticks) &&
      ['plain','stars','custom'].includes(theme.background) && index(theme.photo, backgrounds.length) &&
      index(theme.image, centers.length) && index(theme.center,6) && theme.center >= 0 &&
      (theme.background !== 'custom' || theme.photo >= 0) && (theme.center !== 5 || theme.image >= 0))
  } else {
    requireValid(Array.isArray(value.files) && unique(value.files))
    const choices = group === 'audio' ? ['music','mechanics','victory'].map(c => value.selected?.[c]) : [value.selected]
    requireValid(choices.every(choice => index(choice,value.files.length)))
  }
  for (const item of media(group,value)) {
    requireValid(mediaId(item.id) && text(item.name) && item.name.length <= 512 &&
      (group === 'appearance' ? /\.(gif|webp)$/i : /\.(mp3|wav|ogg|m4a|aac|flac)$/i).test(item.name))
  }
}

export async function validateFile(group, item, file) {
  requireValid(file instanceof File && file.size > 0 && file.size <= (group === 'appearance' ? 10 : 50) * 1024 ** 2)
  const head = Buffer.from(await file.slice(0, 16).arrayBuffer())
  const sig = head.toString('latin1')
  const riff = sig.startsWith('RIFF')
  const frame = head[0] === 255 && (head[1] & 224) === 224
  const formats = {
    gif: /^GIF8[79]a/.test(sig) && head.length >= 10 && head.readUInt16LE(6) <= 4096 && head.readUInt16LE(8) <= 4096,
    webp: riff && sig.slice(8,12) === 'WEBP',
    mp3: sig.startsWith('ID3') || frame,
    wav: riff && sig.slice(8,12) === 'WAVE',
    ogg: sig.startsWith('OggS'),
    m4a: sig.slice(4,8) === 'ftyp',
    aac: frame || sig.startsWith('ID3') || sig.startsWith('ADIF'),
    flac: sig.startsWith('fLaC') || sig.startsWith('ID3'),
  }
  requireValid(formats[item.name.split('.').pop().toLowerCase()] === true)
}

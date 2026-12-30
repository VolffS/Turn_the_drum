export function requireValid(condition) {
  if (!condition) throw Object.assign(new Error('Invalid storage request'), { status: 400 })
}

const color = value => typeof value === 'string' && /^#[\da-f]{6}$/i.test(value)
const text = value => typeof value === 'string' && value.trim().length > 0
const flag = value => typeof value === 'boolean'
const index = (value, limit) => Number.isInteger(value) && value >= -1 && value < limit
const unique = items => items.every(item => item && text(item.id)) &&
  new Set(items.map(item => item.id)).size === items.length
const mediaId = value => typeof value === 'string' && /^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/.test(value)

export const groups = ['presets','catalog','spin','sound','appearance','audio','music','mechanics','victory']

export function validateGame(game) {
  const date = s => text(s) && Number.isFinite(Date.parse(s))
  requireValid(game?.schemaVersion === 2 && mediaId(game.sessionId) && text(game.listId) &&
    text(game.listName) && date(game.startedAt) && flag(game.weighted))
  const { films, rounds, mode, championId } = game
  requireValid(['normal','elimination','tournament'].includes(mode) && Array.isArray(films) &&
    films.length && films.every(f => f && text(f.id) && text(f.title) && color(f.color) &&
      f.enabled === true && Number.isFinite(f.weight) && f.weight > 0) && unique(films))
  requireValid(Array.isArray(rounds) && rounds.length <= Math.max(1,films.length-1))
  const remaining = new Set(films.map(f => f.id))
  for (const [i,r] of rounds.entries()) {
    requireValid(r && r.round === i+1 && date(r.startedAt) && date(r.completedAt) &&
      Number.isInteger(r.seconds) && r.seconds >= 1 && r.seconds <= 120 &&
      Number.isSafeInteger(r.durationMs) && r.durationMs >= 0 && remaining.has(r.resultId))
    if (mode === 'elimination' && films.length > 1) {
      requireValid(r.resultType === 'elimination')
      remaining.delete(r.resultId)
    } else requireValid(r.resultType === 'win')
    if (mode !== 'tournament') requireValid(r.tournament === undefined)
  }
  if (mode === 'tournament') {
    // Проверяем сетку в порядке посева, включая автоматические проходы.
    let players = [...remaining]
    let cursor = 0
    for (let stage = 1; ; stage++) {
      const pairs = 2 ** Math.ceil(Math.log2(Math.max(2,players.length))) / 2
      const games = players.length - pairs
      const winners = []
      let pos = 0
      for (let match = 1; match <= pairs; match++) {
        const bye = pairs > 1 && Math.ceil(match*games/pairs) === Math.ceil((match-1)*games/pairs)
        if (bye) { winners.push(players[pos++]); continue }
        const round = rounds[cursor++]
        if (!round) return requireValid(championId === undefined)
        requireValid(round.tournament?.stage === stage && round.tournament.match === match &&
          players.slice(pos,pos+2).includes(round.resultId))
        winners.push(round.resultId)
        pos += 2
      }
      if (pairs === 1) return requireValid(championId === winners[0])
      players = winners
    }
  }
  if (mode === 'normal' || films.length === 1 && rounds.length)
    requireValid(rounds.length === 1 && championId === rounds[0].resultId)
  else requireValid(championId === (rounds.length && remaining.size === 1 ? [...remaining][0] : undefined))
}

export function media(group, value) {
  if (!value) return []
  if (group === 'appearance') return [...value.backgrounds, ...value.centers]
  if (['audio','music','mechanics','victory'].includes(group)) return value.files
  return []
}

function validateOptions(value, global = false) {
  requireValid(value && typeof value === 'object' && !Array.isArray(value))
  const {random,fixed,min,max,split,mode,automatic,pause} = value
  if (global || [random,fixed,min,max].some(v=>v !== undefined)) {
    requireValid(flag(random) && [fixed,min,max].every(n => typeof n === 'string' && /^\d+$/.test(n) && +n >= 1 && +n <= 120) && +min <= +max)
  }
  if (global || split !== undefined) requireValid(Number.isInteger(split) && split >= 0 && split <= 9)
  if (mode !== undefined) requireValid(['normal','elimination','tournament'].includes(mode))
  if (automatic !== undefined) requireValid(flag(automatic))
  if (pause !== undefined) requireValid(Number.isInteger(pause) && pause >= 1 && pause <= 30)
}

function validatePointer(theme,validRef,empty) {
  const {pointer,pointerImage,pointerSize,pointerTip} = theme
  if ([pointer,pointerImage,pointerSize,pointerTip].every(v=>v === undefined)) return
  requireValid(['drop','lever','cat','custom'].includes(pointer) && flag(pointerTip) &&
    Number.isInteger(pointerSize) && pointerSize >= 50 && pointerSize <= 150 &&
    validRef(pointerImage) && (pointer === 'custom') === (pointerImage !== empty))
}

function validateRim({rim,rimText,rimSeparator,rotateText}) {
  if ([rim,rimText,rimSeparator,rotateText].every(v=>v === undefined)) return
  requireValid(['ticks','lights','text','credits','off'].includes(rim) &&
    typeof rimText === 'string' && Array.from(rimText).length <= 60 &&
    ['•','◆','★','|'].includes(rimSeparator) && flag(rotateText))
}

function validateEffects(theme) {
  const styles = ['', 'premiere','neon','confetti','minimal']
  const {winEffect,eliminationEffect,effectLevel} = theme
  // Older themes have no effect settings.
  if ([winEffect,eliminationEffect,effectLevel].every(v=>v === undefined)) return
  requireValid(styles.includes(winEffect) && (styles.includes(eliminationEffect) || eliminationEffect === 'neonClassic') &&
    ['full','moderate','minimal','off'].includes(effectLevel))
}

export function validate(group, value) {
  requireValid(groups.includes(group) && value && typeof value === 'object' && !Array.isArray(value))
  if (group === 'presets') {
    requireValid(Array.isArray(value.items))
    const names = new Set()
    for (const item of value.items) {
      requireValid(item && text(item.name) && item.name.length <= 60 && !names.has(item.name))
      names.add(item.name)
      if (item.spin !== undefined) validate('spin',item.spin) // Legacy presets
      validate('sound',item.sound)
      const t = item.theme
      requireValid(t)
      validateEffects(t)
      validateRim(t)
      const ref = id => typeof id === 'string' && (id === '' || /^[a-f0-9]{16}-[0-9]+$/.test(id))
      validatePointer(t,ref,'')
      requireValid(t && color(t.accent) && flag(t.chances) && flag(t.ticks) &&
        ['plain','stars','custom'].includes(t.background) && index(t.center,6) && t.center >= 0 &&
        ref(t.photo) && ref(t.image) && Boolean(t.photo) === (t.background === 'custom') &&
        Boolean(t.image) === (t.center === 5) && item.audio &&
        ['music','mechanics','victory'].every(key => ref(item.audio[key])))
    }
  } else if (group === 'catalog') {
    const { lists, schemaVersion, activeListId } = value
    requireValid(schemaVersion === 1 && Array.isArray(lists) && unique(lists) && lists.some(list => list.id === activeListId))
    for (const list of lists) {
      if (list.gameSettings !== undefined) validateOptions(list.gameSettings)
      requireValid(list.preset === undefined || (text(list.preset) && list.preset.length <= 60))
      requireValid(text(list.id) && text(list.name) && flag(list.weighted) && Number.isFinite(Date.parse(list.createdAt)) &&
        Number.isFinite(Date.parse(list.updatedAt)) && Array.isArray(list.films) && unique(list.films))
      for (const film of list.films) {
        requireValid(text(film.id) && text(film.title) && color(film.color) && flag(film.enabled) &&
          Number.isFinite(film.weight) && film.weight > 0)
      }
    }
  } else if (group === 'spin') {
    validateOptions(value,true)
  } else if (group === 'sound') {
    const { clickOffset } = value
    requireValid(clickOffset === undefined ||
      (Number.isInteger(clickOffset) && Math.abs(clickOffset) <= 200 && clickOffset % 5 === 0))
    requireValid(flag(value.muted) && ['volume','music','mechanics','victory'].every(key =>
      Number.isInteger(value[key]) && value[key] >= 0 && value[key] <= 100))
  } else if (group === 'appearance') {
    const { theme, backgrounds, centers } = value
    requireValid(theme)
    validateEffects(theme)
    validateRim(theme)
    requireValid([backgrounds,centers].every(list => Array.isArray(list) && unique(list)))
    validatePointer(theme,id=>index(id,centers.length+backgrounds.length),-1)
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

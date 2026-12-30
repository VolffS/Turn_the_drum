export const channels = ['music','mechanics','victory'] as const
export type Channel = typeof channels[number]
export type AudioLibrary = {files:File[]; selected:Record<Channel,number>}
export const emptyAudio = ():AudioLibrary => ({files:[],selected:{music:-1,mechanics:-1,victory:-1}})

// Compare bytes only for equal sizes, including files with different names.
export async function includeFile(files:File[], file:File) {
  const index = files.indexOf(file)
  if (index >= 0) return index
  let bytes:Uint8Array | undefined
  for (const [i,other] of files.entries()) {
    if (other.size !== file.size) continue
    bytes ??= new Uint8Array(await file.arrayBuffer())
    const candidate = new Uint8Array(await other.arrayBuffer())
    let j = 0
    while (j < candidate.length && candidate[j] === bytes[j]) j++
    if (j === candidate.length) return i
  }
  return files.push(file)-1
}

export const maxAudioBytes = 50 * 1024 ** 2

export async function validate(file: File) {
  if (!/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name) || !file.size || file.size > maxAudioBytes)
    throw new Error('Выберите поддерживаемый аудиофайл до 50 МБ.')
  const probe = new Audio()
  const url = URL.createObjectURL(file)
  try {
    await new Promise<void>((resolve,reject) => {
      probe.oncanplay = () => resolve()
      probe.onerror = () => reject(new Error('Не удалось воспроизвести «' + file.name + '».'))
      probe.preload = 'auto'
      probe.src = url
    })
  } finally {
    probe.removeAttribute('src')
    probe.load()
    URL.revokeObjectURL(url)
  }
}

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

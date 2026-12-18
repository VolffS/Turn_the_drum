export type ServerCapabilities = {
  deployment: 'self-hosted' | 'public'
  access: 'denied' | 'shared' | 'personal'
  storageAvailable: boolean
  mediaLimitBytes?: number
}

// Static builds have no endpoint. Never probe an unrelated host on GitHub Pages.
export async function getServerCapabilities(): Promise<ServerCapabilities | null> {
  const url = document.querySelector<HTMLMetaElement>('meta[name="drum-api"]')?.content
  if (url !== '/api/capabilities') return null
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000), redirect:'error', cache:'no-store' })
    if (!response.ok) return null
    const data = await response.json()
    if (!['self-hosted','public'].includes(data.deployment) ||
        !['denied','shared','personal'].includes(data.access) ||
        typeof data.storageAvailable !== 'boolean' ||
        (data.deployment === 'public' && data.access === 'shared')) return null
    return data
  } catch { return null }
}

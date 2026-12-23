import type { Change, Game } from '../history'
import type { HistoryRecord } from '../results'

let upgradeBlocked = false
function database() {
  return new Promise<IDBDatabase>((resolve,reject) => {
    if (upgradeBlocked) return reject(new Error('База истории занята'))
    const request = indexedDB.open('turn-the-drum.history',2)
    request.onblocked = () => {
      upgradeBlocked = true
      reject(new Error('База истории занята'))
    }
    request.onupgradeneeded = () => {
      // Существующие записи v1 в spins остаются нетронутыми.
      for (const name of ['drafts','games']) {
        const store = request.result.createObjectStore(name,{keyPath:'sessionId'})
        store.createIndex('listId','listId')
        store.createIndex('startedAt','startedAt')
      }
    }
    request.onerror = () => { upgradeBlocked = false; reject(request.error) }
    request.onsuccess = () => {
      if (upgradeBlocked) {
        upgradeBlocked = false
        request.result.close()
      } else resolve(request.result)
    }
  })
}

async function historyTransaction(ids?:string[]) {
  const db = await database()
  try {
    return await new Promise<HistoryRecord[]>((resolve,reject) => {
      const names = db.objectStoreNames.contains('spins') ? ['games','spins'] : ['games']
      const tx = db.transaction(names,ids ? 'readwrite' : 'readonly')
      const records:HistoryRecord[] = []
      tx.oncomplete = () => resolve(records)
      tx.onabort = () => reject(tx.error)
      const selected = new Set(ids)
      for (const name of names) {
        const store = tx.objectStore(name)
        const request = store.getAll()
        request.onsuccess = () => {
          const rows:HistoryRecord[] = request.result
          const finished = new Set(rows.filter(row => row.championId).map(row => row.sessionId))
          for (const row of rows) {
            if (!finished.has(row.sessionId)) continue
            if (!ids) records.push(row)
            else if (selected.has(row.sessionId)) store.delete(row.schemaVersion === 1 ? row.id : row.sessionId)
          }
        }
      }
    })
  } finally { db.close() }
}

export const getHistory = () => historyTransaction()
export async function removeHistory(ids:string[]) { await historyTransaction(ids) }

export async function getDrafts() {
  const db = await database()
  try {
    const request = db.transaction('drafts').objectStore('drafts').getAll()
    return await new Promise<Game[]>((resolve,reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function changeGame({game,expected,discard}:Change) {
  const db = await database()
  try {
    await new Promise<void>((resolve,reject) => {
      const tx = db.transaction(['drafts','games'],'readwrite')
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
      const drafts = tx.objectStore('drafts')
      const games = tx.objectStore('games')
      const current = drafts.get(game.sessionId)
      const finished = games.getKey(game.sessionId)
      finished.onsuccess = () => {
        if (finished.result || (current.result?.rounds.length ?? -1) !== expected) return tx.abort()
        if (game.championId || discard) {
          drafts.delete(game.sessionId)
          if (!discard) games.add(game)
        } else drafts.put(game)
      }
    })
  } finally { db.close() }
}

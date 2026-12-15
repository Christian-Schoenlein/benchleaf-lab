import { guests, reconcile, sample, today } from './memory.mjs'

const DB = 'guest-copy.inn.v1'
const STORE = 'folios'

// Only the current folio exists. Empty folios remain empty across reloads.
export function openLedger(onUpdate, onLost) {
  return new Promise((resolve, reject) => {
    let blocked = false
    const request = indexedDB.open(DB, 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(STORE, { keyPath: 'guest' })
      for (const id of Object.keys(guests)) store.put(sample(id, today()))
    }
    request.onerror = () => reject(new Error('Cannot open guest book.'))
    request.onblocked = () => {
      blocked = true
      reject(new Error('Guest book is busy.'))
    }
    request.onsuccess = () => {
      const db = request.result
      if (blocked) {
        db.close()
        return
      }
      let bus = null
      try {
        bus = new BroadcastChannel(DB)
        bus.onmessage = event => onUpdate(event.data)
      } catch {
        // Focus checks and transaction versions also work without a message channel.
      }
      const close = () => {
        bus?.close()
        db.close()
      }
      db.onversionchange = db.onclose = () => {
        close()
        onLost()
      }

      function transact(guest, action = null, expected = null) {
        return new Promise((done, fail) => {
          let result
          const tx = db.transaction(STORE, 'readwrite')
          const store = tx.objectStore(STORE)
          const get = store.get(guest)
          get.onsuccess = () => {
            try {
              result = reconcile(get.result, guest, today(), action, expected)
              if (result.dirty) store.put(result.record)
            } catch {
              tx.abort()
            }
          }
          tx.onabort = () => fail(new Error('Guest book operation failed.'))
          tx.oncomplete = () => {
            if (result.dirty) {
              try {
                bus?.postMessage({ guest, revision: result.record.revision })
              } catch {
                // Commit already succeeded. Refresh on focus remains available.
              }
            }
            done(result)
          }
        })
      }
      resolve({ transact, close, temporary: false })
    }
  })
}

// Explicit opt-in sandbox when opening IndexedDB is blocked.
// This never reads or clears another copy in durable storage.
export function temporaryLedger() {
  const data = new Map(Object.keys(guests).map(guest => [guest, sample(guest, today())]))
  return {
    temporary: true,
    close() { data.clear() },
    async transact(guest, action = null, expected = null) {
      const result = reconcile(data.get(guest), guest, today(), action, expected)
      data.set(guest, result.record)
      return result
    }
  }
}

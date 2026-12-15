import { ensure } from './policy.mjs';
import { genesis, review, seal, verify } from './audit.mjs';
import { makeDocument } from './documents.mjs';

function value(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function openDesk() {
  ensure(globalThis.crypto?.subtle, 'Use HTTPS or localhost to verify the audit.');
  const request = indexedDB.open('hold-the-front-bellwether-v1', 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore('decisions', { keyPath: 'n' });
    request.result.createObjectStore('outbox', { keyPath: 'n' });
  };
  const db = await value(request);
  db.onversionchange = () => db.close();
  return db;
}

export async function readDesk(db) {
  const tx = db.transaction(['decisions', 'outbox']);
  const [history, outbox] = await Promise.all(['decisions', 'outbox'].map(name => value(tx.objectStore(name).getAll())));
  const proof = await verify(history, outbox);
  return { history, outbox, ...proof };
}

// Prepare the document and cryptographic digests outside the IDB transaction.
// Checking the current head inside the write lock binds the decision to the
// reviewed snapshot, even if an editor in another tab got there first.
export async function commit(db, snapshot, command) {
  const decision = review(snapshot.history, command);
  const body = await makeDocument(decision);
  const record = await seal(decision, body);
  const tx = db.transaction(['decisions', 'outbox'], 'readwrite');
  const log = tx.objectStore('decisions');
  const outbox = tx.objectStore('outbox');
  let stale = false;
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () => reject(stale ? new Error('stale') : tx.error || new Error('write'));
    const request = log.openCursor(null, 'prev');
    request.onsuccess = () => {
      const current = request.result?.value;
      if ((current?.digest ?? genesis) !== record.previous || (current?.n || 0) !== record.n - 1) {
        stale = true;
        tx.abort();
        return;
      }
      log.add(record);
      if (body) outbox.add({ n: record.n, body });
      if (command.kind === 'withdraw' && record.outcome.route === 'execute') outbox.delete(command.ticket);
    };
  });
  return { snapshot: await readDesk(db), record };
}

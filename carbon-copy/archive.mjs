import {
  Stop, requireThat, simulate, simulateUndo, signature, verifyEffect, fileById
} from './model.mjs';
import { readSample, checkBlobs, lateOrder, withoutLateOrder } from './sample.mjs';

const database = 'carbon-copy-north-coast-v1';
const tables = ['files', 'links', 'vault', 'meta'];

function result(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Callbacks here may await IndexedDB requests only. Hashing, rendering and
// user input happen outside these short transactions.
async function transaction(db, mode, action) {
  const tx = db.transaction(tables, mode);
  const closed = new Promise(resolve => {
    tx.oncomplete = () => resolve(null);
    tx.onabort = () => resolve(tx.error || new Stop('aborted'));
  });
  const stores = Object.fromEntries(tables.map(name => [name, tx.objectStore(name)]));
  try {
    const data = await action(stores);
    const error = await closed;
    if (error) throw error;
    return data;
  } catch (error) {
    try { tx.abort(); } catch { /* An IDB error may have already aborted it. */ }
    await closed;
    throw error;
  }
}

async function inspect(stores) {
  const [files, links, vault, meta] = await Promise.all([
    result(stores.files.getAll()), result(stores.links.getAll()),
    result(stores.vault.getAll()), result(stores.meta.get('archive'))
  ]);
  if (!meta) {
    requireThat(!files.length && !links.length && !vault.length);
    return null;
  }
  // Check payload lengths while a write can still abort. Full SHA-256
  // verification happens outside the transaction on every durable read.
  for (const { blob, size } of [...files, ...vault]) {
    requireThat(blob instanceof Blob ? blob.size === size :
      blob instanceof ArrayBuffer && blob.byteLength === size);
  }
  return { ...meta, files, links, vault };
}

function saveHeader(stores, { revision, receipt }) {
  return result(stores.meta.put({ revision, receipt }, 'archive'));
}

export async function openArchive() {
  requireThat(globalThis.crypto?.subtle, 'origin');
  const request = indexedDB.open(database, 1);
  request.onupgradeneeded = () => {
    for (const name of tables) {
      request.result.createObjectStore(name, name === 'meta' ? undefined : { keyPath: 'id' });
    }
  };
  const db = await result(request);
  db.onversionchange = () => db.close();

  if (!await transaction(db, 'readonly', inspect)) {
    const seed = initial => transaction(db, 'readwrite', async stores => {
      if (await inspect(stores)) return; // A second tab may have seeded it first.
      await Promise.all([
        ...initial.files.map(row => result(stores.files.add(row))),
        ...initial.links.map(row => result(stores.links.add(row))),
        saveHeader(stores, initial)
      ]);
      verifyEffect(initial, await inspect(stores));
    });
    const initial = await readSample();
    try {
      await seed(initial);
    } catch (error) {
      // Some private WebKit stores reject Blob values. Preserve the same
      // bytes as ArrayBuffers in that case, after the first transaction aborts.
      if (!['UnknownError', 'DataCloneError'].includes(error.name)) throw error;
      const files = await Promise.all(initial.files.map(async row =>
        ({ ...row, blob: await row.blob.arrayBuffer() })));
      await seed({ ...initial, files });
    }
  }
  return db;
}

export async function readArchive(db) {
  const state = await transaction(db, 'readonly', inspect);
  requireThat(state);
  return checkBlobs(state);
}

async function preflight(db, reviewed) {
  const current = await readArchive(db);
  requireThat(signature(current) === signature(reviewed), 'changed');
  return current;
}

// A committed inbound order is independent of the approved cleanup. It does
// not change the file revision. It can arrive after preflight, just like
// another application writing into the same order store.
async function receiveOrder(db, current, order) {
  await transaction(db, 'readwrite', async stores => {
    const snapshot = await inspect(stores);
    requireThat(signature(current) === signature(snapshot), 'changed');
    await result(stores.links.add(order));
    verifyEffect({ ...current, links: [...current.links, order] }, await inspect(stores));
  });
}

async function write(db, before, after, mutate) {
  await transaction(db, 'readwrite', async stores => {
    const header = await result(stores.meta.get('archive'));
    requireThat(header.revision === before.revision, 'changed');
    await mutate(stores);
    await saveHeader(stores, after);
    // This is a read of actual staged records. A missing target aborts *all*
    // deletes, link changes and recovery writes in this transaction.
    verifyEffect(after, await inspect(stores));
  });
  return readArchive(db);
}

export async function deleteProofs(db, reviewed, intent, withLateOrder = false) {
  const before = await preflight(db, reviewed);
  const plan = simulate(before, intent);
  requireThat(plan.ready, 'blocked');
  if (withLateOrder) await receiveOrder(db, before, lateOrder(plan));
  return write(db, before, plan.after, async stores => {
    const changes = [];
    for (const row of plan.after.vault) changes.push(result(stores.vault.add(row)));
    for (const { next, status } of plan.effects) {
      if (status === 'relinked') changes.push(result(stores.links.put(next)));
    }
    for (const { proof } of plan.picked) changes.push(result(stores.files.delete(proof.id)));
    await Promise.all(changes);
  });
}

export async function restoreProofs(db, reviewed) {
  const current = await preflight(db, reviewed);
  const restored = simulateUndo(current);
  return write(db, current, restored, async stores => {
    const changes = [];
    for (const { file, source } of current.receipt.removed) {
      changes.push(result(stores.files.add(fileById(restored.files, file.id))));
      if (!source) changes.push(result(stores.vault.delete(file.id)));
    }
    for (const link of restored.links) {
      if (fileById(current.links, link.id).target !== link.target) {
        changes.push(result(stores.links.put(link)));
      }
    }
    await Promise.all(changes);
  });
}

export async function withdrawOrder(db, reviewed) {
  const current = await preflight(db, reviewed);
  return write(db, current, withoutLateOrder(current), stores => result(stores.links.delete('rush')));
}

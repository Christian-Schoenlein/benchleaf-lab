import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  allCandidates, fileById, measure, missingLinks, protect, scan,
  signature, simulate, simulateUndo, verifyEffect
} from '../model.mjs';
import {
  catalog, checkBlobs, checkInventory, lateOrder, newArchive, withoutLateOrder
} from '../sample.mjs';

const original = newArchive();
const all = allCandidates(original);
const initial = simulate(original, all);
const repaired = simulate(original, protect(initial));
const withOrder = { ...original, links: [...original.links, lateOrder(repaired)] };

const readImage = file => readFile(new URL('../proofs/' + file.asset + '.jpg', import.meta.url));
const delivered = catalog.filter(file => file.role === 'delivery');

test('only unambiguous exact copies and superseded versions qualify', () => {
  const pairs = scan(original.files);
  assert.equal(pairs.length, 6);
  assert.equal(pairs.filter(pair => pair.exact).length, 4);
  const { proof, master } = pairs[1];
  assert.deepEqual(scan([proof]), []);
  assert.deepEqual(scan([proof, { ...master, capture: master.capture + 1 }]), []);
  assert.deepEqual(scan([proof, master, { ...master, id: 'Other' }]), []);
  assert.deepEqual(scan([{ ...proof, version: master.version }, master]), []);
  assert.deepEqual(scan(delivered), []);
});

test('the first projection counts both broken jobs and charges for unique undo bytes', () => {
  assert.deepEqual(measure(original), { count: 12, active: 7170058, held: 0, payload: 7170058 });
  assert.deepEqual(measure(initial.after), { count: 6, active: 3543875, held: 1328251, payload: 4872126 });
  assert.equal(initial.saved, 2297932);
  assert.equal(initial.ready, false);
  assert.deepEqual(missingLinks(initial.after).map(link => link.id), ['cover', 'lab']);
  assert.throws(() => verifyEffect(initial.after, initial.after), { code: 'missing-link' });
});

test('repair leaves the pinned proof alone and redirects only a matching cover', () => {
  assert.equal(repaired.ready, true);
  assert.deepEqual(measure(repaired.after), { count: 7, active: 4166729, held: 705397, payload: 4872126 });
  assert.equal(repaired.saved, initial.saved);
  assert.equal(fileById(repaired.after.links, 'cover').target, 'Cove');
  assert.equal(fileById(repaired.after.links, 'lab').target, 'Beacon-v1');
  assert.deepEqual(repaired.after.vault.map(file => file.id), ['Swell-v1']);
  const incompatible = { ...original, links: [{ ...original.links[0], target: 'Beacon-v1' }] };
  const failed = simulate(incompatible, { ...all, relink: true });
  assert.equal(failed.ready, false);
  assert.equal(protect(failed).ids.includes('Beacon-v1'), false);
});

test('empty, duplicate and ineligible requests cannot execute', () => {
  assert.equal(simulate(original, { ids: [], relink: false }).ready, false);
  for (const ids of [['Cove'], ['not-a-proof'], ['Lido-copy', 'Lido-copy']]) {
    assert.throws(() => simulate(original, { ids, relink: false }), { code: 'invalid-pick' });
  }
  assert.throws(() => simulate(repaired.after, all), { code: 'pending-undo' });
  assert.throws(() => simulateUndo(original), { code: 'no-undo' });
});

test('all 256 combinations of picks, repair mode and order arrival preserve invariants', () => {
  for (const snapshot of [original, withOrder]) {
    const immutable = structuredClone(snapshot);
    for (let mask = 0; mask < 64; mask++) {
      const ids = all.ids.filter((_, n) => mask & (1 << n));
      for (const relink of [false, true]) {
        const plan = simulate(snapshot, { ids, relink });
        const lost = snapshot.links.filter(link =>
          ids.includes(link.target) && (link.kind === 'print' || !relink));
        assert.deepEqual(missingLinks(plan.after), lost);
        assert.equal(plan.ready, ids.length > 0 && !lost.length);
        const duplicateBytes = snapshot.files.filter(file =>
          ids.includes(file.id) && delivered.some(other => other.sha === file.sha)
        ).reduce((sum, file) => sum + file.size, 0);
        assert.equal(plan.saved, duplicateBytes);
        const safe = simulate(snapshot, protect(plan));
        assert.equal(safe.issues.length, 0);
        assert.deepEqual(missingLinks(safe.after), []);
        assert.ok(delivered.every(file => fileById(safe.after.files, file.id)));
        if (safe.ready) {
          checkInventory(safe.after);
          const undone = simulateUndo(safe.after);
          assert.equal(undone.revision, snapshot.revision + 2);
          assert.equal(signature({ ...undone, revision: snapshot.revision }), signature(snapshot));
        }
      }
    }
    assert.deepEqual(snapshot, immutable);
  }
});

test('a late order fails the final guard and survives the corrected deletion and undo', () => {
  const rush = withOrder.links.at(-1);
  assert.equal(rush.target, 'Lido-copy');
  const actual = { ...repaired.after, links: [...repaired.after.links, rush] };
  assert.throws(() => verifyEffect(repaired.after, actual), { code: 'missing-link' });
  const corrected = simulate(withOrder, protect(simulate(withOrder, repaired.request)));
  assert.equal(corrected.saved, 1742767);
  assert.deepEqual(measure(corrected.after), { count: 8, active: 4721894, held: 705397, payload: 5427291 });
  assert.throws(() => withoutLateOrder(corrected.after), { code: 'cannot-withdraw' });
  const undone = simulateUndo(corrected.after);
  assert.deepEqual(undone.links, withOrder.links);
  assert.deepEqual(withoutLateOrder(undone).links, original.links);
  assert.throws(() => lateOrder(corrected), { code: 'cannot-insert' });
});

test('one file can acquire a pinned print ticket as well as a flexible gallery link', () => {
  const coverOnly = simulate(original, { ids: ['Cove-copy'], relink: true });
  const rush = lateOrder(coverOnly);
  assert.equal(rush.target, 'Cove-copy');
  const changed = { ...original, links: [...original.links, rush] };
  const attempt = simulate(changed, coverOnly.request);
  assert.equal(attempt.issues.length, 1);
  assert.deepEqual(protect(attempt).ids, []);
});

test('unexpected effects fail closed even when all reference targets exist', () => {
  const snapshot = repaired.after;
  assert.throws(() => verifyEffect(snapshot, { ...snapshot, revision: 512 }), { code: 'changed' });
  assert.throws(() => verifyEffect(snapshot, { ...snapshot, links: snapshot.links.slice(1) }), { code: 'changed' });
  assert.throws(() => checkInventory({ ...snapshot, vault: [] }), { code: 'integrity' });
  assert.throws(() => simulateUndo({ ...snapshot, vault: [] }), { code: 'integrity' });
  assert.throws(() => simulateUndo({ ...snapshot, files: snapshot.files.filter(file => file.id !== 'Cove') }),
    { code: 'integrity' });
});

test('real JPEG bytes survive both journal paths and damaged bytes are rejected', async () => {
  for (const asBlob of [false, true]) {
    const files = await Promise.all(catalog.map(async file => {
      const buffer = await readImage(file);
      const blob = asBlob ? new Blob([buffer]) : Uint8Array.from(buffer).buffer;
      return { ...file, blob };
    }));
    const current = await checkBlobs(newArchive(files));
    const { after } = simulate(current, repaired.request);
    const restored = await checkBlobs(simulateUndo(structuredClone(await checkBlobs(after))));
    assert.equal(signature({ ...restored, revision: 0 }), signature(original));
    const damaged = structuredClone(after);
    const bytes = new Uint8Array(await readImage(damaged.vault[0]));
    bytes[9] ^= 1;
    damaged.vault[0].blob = asBlob ? new Blob([bytes]) : bytes.buffer;
    await assert.rejects(checkBlobs(damaged), { code: 'integrity' });
  }
});

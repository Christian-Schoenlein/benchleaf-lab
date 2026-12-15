import { requireThat, simulate, signature, fileById } from './model.mjs';

const assets = {
  '01': [538501, '352f46540de34006bfc9020e44f8fee904ec8a99242d859ee818d68cb3f6508a'],
  '02': [609602, '648e2cec1c392bc2115611597399e64caf841f10f7c6bca13642cf71add0c068'],
  '02-b': [622854, 'd716fbaf1e319a6c7d9580049992393f238b7f65e374dd56a4b7becaa3795c27'],
  '03': [555165, '3ebc9fe299896a342bdc8ec5b764879ffef0e9978124339d5d80736364f4a539'],
  '04': [624571, '9418e3764c94e1e53023485b39a5a7609411d34a5b9b637186b18cc6e8517ff8'],
  '05': [579695, 'cbc284a4dd32de089822ff3282475f6e4eb7c130d6bc6a06fccbe71e16cbb05c'],
  '06': [705397, 'fcccabc2b1c7d950f67c09a03cf9dc9005b594c2125405ec49e44048f6e3dd68'],
  '06-b': [636341, 'c4bc29833d16e3c19390a1ee368be52b7603d019db0ff276ff4d2b5fb4f80906']
};

const studies = [
  ['Cove', 'Gulls over a tangerine sunset', '01', '01'],
  ['Beacon', 'A striped lighthouse on a rocky headland', '02', '02-b'],
  ['Lido', 'Striped parasols at the water’s edge', '03', '03'],
  ['Drift', 'A white sail crossing a mountain inlet', '04', '04'],
  ['Stacks', 'Sea stacks in the last light', '05', '05'],
  ['Swell', 'Two surfers in foaming water', '06-b', '06']
];

export const catalog = studies.flatMap(([name, alt, approved, proof], i) => {
  const revised = approved !== proof;
  return [approved, proof].map((asset, index) => {
    const [size, sha] = assets[asset];
    return {
      id: name + (revised ? index ? '-v1' : '-v2' : index ? '-copy' : ''),
      capture: i + 1, alt, asset, size, sha,
      role: index ? 'proof' : 'delivery', version: revised && !index ? 2 : 1
    };
  });
});

export const jobs = [
  { id: 'cover', kind: 'cover', client: 'Muir House', target: 'Cove-copy' },
  { id: 'lab', kind: 'print', client: 'Isle Press', target: 'Beacon-v1', ticket: 218, quantity: 4 }
];

export function newArchive(files = catalog) {
  return { files, links: jobs, vault: [], receipt: null, revision: 0 };
}

export function lateOrder(plan) {
  requireThat(plan.ready && !fileById(plan.before.links, 'rush'), 'cannot-insert');
  const unlinked = plan.picked.find(({ proof }) =>
    !plan.before.links.some(link => link.target === proof.id));
  return {
    id: 'rush', kind: 'print', client: 'Tide Studio', ticket: 219, quantity: 2,
    target: (unlinked || plan.picked[0]).proof.id, request: plan.request
  };
}

export function withoutLateOrder(state) {
  requireThat(!state.receipt && fileById(state.links, 'rush'), 'cannot-withdraw');
  return {
    ...state, revision: state.revision + 1,
    links: state.links.filter(link => link.id !== 'rush')
  };
}

// A closed sample lets us check the inventory (including the undo receipt)
// independently of the records in IndexedDB. Never reseed a damaged archive.
export function checkInventory(state) {
  requireThat(Number.isSafeInteger(state.revision) && state.revision >= 0);
  let expected = newArchive();
  const late = fileById(state.links, 'rush');
  if (late) {
    const extra = lateOrder(simulate(expected, late.request));
    expected = { ...expected, links: [...expected.links, extra] };
  }
  if (state.receipt) {
    const plan = simulate(expected, state.receipt.request);
    requireThat(plan.ready);
    expected = plan.after;
  }
  expected.revision = state.revision;
  requireThat(signature(state) === signature(expected));
}

export async function checkBlobs(state) {
  checkInventory(state);
  for (const file of [...state.files, ...state.vault]) {
    const bytes = file.blob instanceof Blob ? await file.blob.arrayBuffer() : file.blob;
    requireThat(bytes instanceof ArrayBuffer && bytes.byteLength === file.size);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const sha = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    requireThat(sha === file.sha);
  }
  return state;
}

export async function readSample() {
  const blobs = new Map(await Promise.all(Object.keys(assets).map(async asset => {
    const url = new URL('./proofs/' + asset + '.jpg', import.meta.url);
    const response = await fetch(url, { mode: 'same-origin', credentials: 'omit' });
    requireThat(response.ok, 'samples');
    return [asset, await response.blob()];
  })));
  const files = await Promise.all(catalog.map(async file => {
    const bytes = await blobs.get(file.asset).arrayBuffer();
    return { ...file, blob: new Blob([bytes], { type: 'image/jpeg' }) };
  }));
  return checkBlobs(newArchive(files));
}

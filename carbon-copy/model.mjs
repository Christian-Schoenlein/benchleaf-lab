// The planner accepts snapshots. It does not open the database or mutate its input.
export class Stop extends Error {
  constructor(code, detail = {}) {
    super(code);
    this.code = code;
    this.detail = detail;
  }
}

export function requireThat(condition, code = 'integrity', detail) {
  if (!condition) throw new Stop(code, detail);
}

export const fileById = (rows, id) => rows.find(row => row.id === id);
export const metadata = ({ blob, ...fields }) => fields;

function total(rows) {
  return rows.reduce((sum, item) => sum + item.size, 0);
}

export function measure({ files, vault }) {
  const active = total(files);
  const held = total(vault);
  return { count: files.length, active, held, payload: active + held };
}

// Only compare exports of the same capture. A signed delivery always survives.
// Bytes have already been checked when the snapshot enters the planner.
export function scan(files) {
  const candidates = [];
  for (const proof of files) {
    if (proof.role !== 'proof') continue;
    const matches = files.filter(f => f.capture === proof.capture && f.role === 'delivery');
    if (matches.length !== 1) continue;
    const [master] = matches;
    const exact = proof.sha === master.sha && proof.size === master.size;
    if (exact || proof.version < master.version) candidates.push({ proof, master, exact });
  }
  return candidates.sort((a, b) => a.proof.capture - b.proof.capture);
}

export function allCandidates(state) {
  return { ids: scan(state.files).map(pair => pair.proof.id), relink: false };
}

export function simulate(state, intent) {
  requireThat(!state.receipt && !state.vault.length, 'pending-undo');
  const pairs = scan(state.files);
  const targets = new Set(intent.ids);
  const picked = pairs.filter(pair => targets.has(pair.proof.id));
  requireThat(picked.length === intent.ids.length && typeof intent.relink === 'boolean', 'invalid-pick');

  const effects = state.links.map(link => {
    const pair = picked.find(row => row.proof.id === link.target);
    if (!pair) return { link, next: link, status: 'kept' };
    // A lab ticket is pinned to the exact proof ID, even for an identical file.
    if (intent.relink && link.kind === 'cover' && pair.exact) {
      return { link, next: { ...link, target: pair.master.id }, status: 'relinked' };
    }
    return { link, next: link, status: 'broken' };
  });

  const issues = effects.filter(effect => effect.status === 'broken');
  const request = { ids: picked.map(({ proof }) => proof.id), relink: intent.relink };
  const receipt = {
    request,
    links: state.links,
    removed: picked.map(({ proof, master, exact }) => ({
      file: metadata(proof), source: exact ? master.id : null
    }))
  };
  const after = {
    files: state.files.filter(file => !targets.has(file.id)),
    links: effects.map(effect => effect.next),
    vault: picked.filter(pair => !pair.exact).map(pair => pair.proof),
    revision: state.revision + 1,
    receipt
  };
  return {
    before: state, after, request, pairs, picked, effects, issues,
    ready: picked.length > 0 && !issues.length,
    saved: measure(state).payload - measure(after).payload
  };
}

export function protect(plan) {
  const keep = new Set();
  for (const { link } of plan.issues) {
    const pair = plan.pairs.find(({ proof }) => proof.id === link.target);
    if (link.kind !== 'cover' || !pair.exact) keep.add(link.target);
  }
  return { ids: plan.request.ids.filter(id => !keep.has(id)), relink: true };
}

export function simulateUndo(state) {
  requireThat(state.receipt, 'no-undo');
  const { removed, links } = state.receipt;
  const files = [...state.files];
  for (const { file, source } of removed) {
    const row = source ? fileById(state.files, source) : fileById(state.vault, file.id);
    requireThat(!fileById(files, file.id) && row?.sha === file.sha && row.size === file.size);
    files.push({ ...file, blob: row.blob });
  }
  return { files, links, vault: [], receipt: null, revision: state.revision + 1 };
}

export function missingLinks(state) {
  return state.links.filter(link => !fileById(state.files, link.target));
}

// Order-independent metadata comparison. Payloads are hashed separately.
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}
export function signature(state) {
  const ordered = rows => [...rows].sort((a, b) => a.id.localeCompare(b.id, 'en'));
  return JSON.stringify(canonical({
    ...state,
    files: ordered(state.files.map(metadata)),
    vault: ordered(state.vault.map(metadata)),
    links: ordered(state.links)
  }));
}

// The final gate runs on records read back from the still-open transaction.
export function verifyEffect(expected, actual) {
  const broken = missingLinks(actual);
  requireThat(!broken.length, 'missing-link', { broken });
  requireThat(signature(actual) === signature(expected), 'changed');
}

import { decide, ensure, policy, propose, times } from './policy.mjs';

export const genesis = '0'.repeat(64);

export function canonical(value) {
  function normalize(item) {
    if (item === null || typeof item !== 'object') return item;
    if (Array.isArray(item)) return item.map(normalize);
    return Object.fromEntries(Object.keys(item).sort().map(key => [key, normalize(item[key])]));
  }
  return JSON.stringify(normalize(value));
}

export async function hash(content) {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export function project(history, run = history.at(-1)?.run || 1) {
  const finished = {};
  const latest = {};
  for (const row of history) {
    if (row.run !== run) continue;
    const desk = row.input.desk;
    latest[desk] = row;
    if (row.outcome.route !== 'execute') continue;
    if (row.command.kind === 'withdraw') delete finished.delivery;
    else finished[desk] = row.n;
  }
  return { run, latest, finished };
}

function withdrawal(command, active) {
  ensure(Number.isSafeInteger(command.ticket) && command.ticket > 0 && times.includes(command.clock));
  const ok = active === command.ticket;
  return {
    input: { desk: 'delivery', action: 'Withdraw ticket #' + command.ticket, clock: command.clock, active: active ?? null },
    signals: {
      credits: Number(ok), required: 1, confidence: ok ? 100 : 0,
      risk: ok ? 1 : 4, reach: 1, recovery: 0, uncertainty: ok ? 0 : 3, conflict: !ok,
      cost: 'The reader can request another replacement.',
      harm: 'A missed stop could go unresolved.',
      evidence: [{ name: 'Pending ticket', detail: active ? '#' + active : 'None', accepted: ok }],
      basis: 'Only the current pending ticket can be withdrawn.',
      missing: ok ? [] : ['Matching ticket']
    },
    trace: [{ name: 'Ticket no longer pending', applies: !ok, route: 'refuse' },
      ...(ok ? [{ name: 'Matching ticket', applies: true, route: 'execute' }] : [])],
    outcome: { route: ok ? 'execute' : 'refuse', target: null, artifact: null, question: null,
      rule: ok ? 'Matching ticket' : 'Ticket no longer pending',
      reason: ok ? 'The ticket matched the pending request and was removed from the local queue.' : 'That ticket is no longer pending.' }
  };
}

export function review(history, command) {
  const last = history.at(-1);
  const run = command.run;
  ensure(run === (last?.run || 1) || (last && run === last.run + 1));
  const state = project(history, run);
  let result;
  if (command.kind === 'review') {
    const input = propose(command.desk, command.settings);
    result = { input, ...decide(input, state.finished[command.desk]) };
  } else {
    ensure(command.kind === 'withdraw' && run === last?.run);
    result = withdrawal(command, state.finished.delivery);
  }
  return {
    policy, n: history.length + 1, run, previous: last?.digest || genesis,
    command, ...result
  };
}

export async function seal(decision, document = null) {
  ensure(!!decision.outcome.artifact === !!document);
  const file = document ? {
    name: 'bellwether-' + decision.n + '.svg',
    bytes: new TextEncoder().encode(document).length,
    digest: await hash(document)
  } : null;
  const record = { ...decision, recorded: new Date().toISOString(), file };
  return { ...record, digest: await hash(canonical(record)) };
}

// Replay against earlier decisions, including duplicate prevention and
// withdrawals. Verify stored documents when the local outbox is available.
export async function verify(history, outbox) {
  ensure(Array.isArray(history));
  const expected = new Map();
  const prior = [];
  for (const row of history) {
    const { digest, file, recorded, ...decision } = row;
    ensure(canonical(review(prior, row.command)) === canonical(decision));
    ensure(Number.isFinite(Date.parse(recorded)));
    ensure(digest === await hash(canonical({ ...decision, file, recorded })));
    ensure(!!file === !!decision.outcome.artifact);
    if (file) {
      ensure(file.name === 'bellwether-' + row.n + '.svg' && /^[a-f0-9]{64}$/.test(file.digest) && file.bytes > 0);
      expected.set(row.n, file);
    }
    if (row.command.kind === 'withdraw' && row.outcome.route === 'execute') {
      ensure(expected.delete(row.command.ticket));
    }
    prior.push(row);
  }
  if (outbox) {
    ensure(outbox.length === expected.size);
    for (const { n, body } of outbox) {
      const file = expected.get(n);
      ensure(file && file.bytes === new TextEncoder().encode(body).length && file.digest === await hash(body));
      expected.delete(n);
    }
  }
  return { count: history.length, head: prior.at(-1)?.digest || genesis };
}

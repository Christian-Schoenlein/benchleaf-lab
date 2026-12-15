import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaults } from '../policy.mjs';
import { canonical, genesis, hash, project, review, seal, verify } from '../audit.mjs';
import { makeDocument } from '../documents.mjs';

const action = (desk, changes = {}, run = 1) => ({
  kind: 'review', desk, run, settings: { ...defaults(desk), ...changes }
});
const withdraw = ticket => ({ kind: 'withdraw', run: 1, ticket, clock: '18:00' });

async function append(log, command) {
  const decision = review(log, command);
  const body = await makeDocument(decision);
  const record = await seal(decision, body);
  log.push(record);
  return { n: record.n, body };
}

test('Previews are pure and refuse malformed run transitions', () => {
  const history = [];
  const preview = review(history, action('front'));
  assert.equal(history.length, 0);
  assert.equal(preview.previous, genesis);
  assert.equal(preview.file, undefined);
  assert.throws(() => review(history, action('front', {}, 2)));
  assert.throws(() => review(history, withdraw(1)));
  assert.throws(() => review(history, { kind: 'unknown', run: 1 }));
});

test('Local actions produce distinct documents and refusal produces none', async () => {
  const log = [];
  const question = await append(log, action('front', { chain: 'loop' }));
  const referral = await append(log, action('front', { reach: 'region', station: 'confirms' }));
  const hold = await append(log, action('rights'));
  const refused = await append(log, action('rights', { clock: '18:35' }));
  assert.match(question.body, /Question for Station desk/);
  assert.match(referral.body, /Referral to Senior editor/);
  assert.match(hold.body, /Hold until 18:15/);
  for (const { body } of [question, referral, hold]) {
    assert.match(body, /Original action held/);
    assert.doesNotMatch(body, /<image/);
  }
  assert.equal(refused.body, null);
  assert.equal(log.at(-1).file, null);
  assert.deepEqual(await verify(log, [question, referral, hold]), { count: 4, head: log.at(-1).digest });
  await assert.rejects(() => seal(review(log, action('front')), null));
  await assert.rejects(() => seal(review(log, action('front', { station: 'denies' })), '<svg/>'));
});

test('Artwork integrity is checked before preparing either authorized copy', async t => {
  const art = new URL('../art/night-train.png', import.meta.url);
  const png = await readFile(art);
  const copy = review([], action('front', { station: 'confirms' }));
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.href, art.href);
    return new Response('damaged asset');
  });
  await assert.rejects(() => makeDocument(copy), /illustration/);
  globalThis.fetch.mock.mockImplementation(async () => new Response(png));
  const plate = await makeDocument(copy);
  const licensed = await makeDocument(review([], action('rights', { clock: '18:20' })));
  assert.match(plate, /6,000 copies/);
  assert.match(licensed, /G-71 · Harbor Review/);
  for (const doc of [plate, licensed]) {
    assert.ok(doc.includes('data:image/png;base64,' + png.toString('base64')));
    assert.doesNotMatch(doc, /<script|href="https?:/);
  }
});

test('Withdrawal removes one queued ticket, preserves its receipt and permits a new request', async () => {
  const log = [];
  const first = await append(log, action('delivery'));
  assert.equal(project(log).finished.delivery, 1);
  assert.match(first.body, /Route 7/);
  await append(log, action('delivery'));
  assert.equal(log.at(-1).outcome.rule, 'Duplicate action');
  await append(log, withdraw(2));
  assert.equal(log.at(-1).outcome.route, 'refuse');
  await verify(log, [first]);
  await append(log, withdraw(1));
  assert.equal(log.at(-1).outcome.route, 'execute');
  assert.equal(project(log).finished.delivery, undefined);
  assert.equal(log[0].file.digest, await hash(first.body));
  await verify(log, []);
  await assert.rejects(() => verify(log, [first]));
  const second = await append(log, action('delivery'));
  assert.equal(project(log).finished.delivery, 5);
  await append(log, withdraw(1));
  assert.equal(log.at(-1).outcome.route, 'refuse');
  await verify(log, [second]);
});

test('A rehearsal isolates active decisions and keeps the previous chain', async () => {
  const log = [];
  const first = await append(log, action('delivery'));
  const second = await append(log, action('delivery', {}, 2));
  assert.equal(log[1].previous, log[0].digest);
  assert.equal(log[1].outcome.route, 'execute');
  assert.equal(project(log, 1).finished.delivery, 1);
  assert.equal(project(log).finished.delivery, 2);
  assert.throws(() => review(log, action('delivery', {}, 1)));
  assert.throws(() => review(log, action('delivery', {}, 4)));
  await verify(log, [first, second]);
});

test('Replay rejects reordered, omitted or edited events and broken document sets', async () => {
  const log = [];
  const first = await append(log, action('front'));
  const second = await append(log, action('delivery'));
  const exported = JSON.parse(JSON.stringify(log));
  await verify(exported);
  assert.equal(log[1].previous, log[0].digest);
  assert.equal(log[0].file.bytes, Buffer.byteLength(first.body));
  await assert.rejects(() => verify(log.slice(1)));
  await assert.rejects(() => verify([...log].reverse()));
  await assert.rejects(() => verify(log, [first]));
  await assert.rejects(() => verify(log, [first, first]));
  await assert.rejects(() => verify(log, [second, { ...first, body: first.body.replace('Station', 'Library') }]));
  const altered = structuredClone(log);
  altered[0].recorded = new Date(0).toISOString();
  await assert.rejects(() => verify(altered));
});

test('A recomputed digest cannot hide a decision that disagrees with policy', async () => {
  const log = [];
  await append(log, action('front', { chain: 'loop' }));
  const [record] = log;
  for (const edit of [
    row => { row.signals.confidence = 100; },
    row => { row.outcome.reason = 'Everything checks out.'; },
    row => { row.trace[0].applies = true; },
    row => { row.policy = 'unrecognized'; },
    row => { row.input.reports[0].origin = 'new source'; }
  ]) {
    const { digest: _, ...changed } = structuredClone(record);
    edit(changed);
    const digest = await hash(canonical(changed));
    await assert.rejects(() => verify([{ ...changed, digest }]));
  }
});

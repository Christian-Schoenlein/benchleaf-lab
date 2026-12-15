import test from 'node:test';
import assert from 'node:assert/strict';
import { controls, decide, defaults, desks, minute, propose, routes, times, traceReports } from '../policy.mjs';

const proposal = (desk, changes = {}) => propose(desk, { ...defaults(desk), ...changes });
const result = (desk, changes = {}) => decide(proposal(desk, changes));

function* cases(desk) {
  const [[a, , first], [b, , second]] = controls[desk];
  for (const [left, right] of Object.keys(first).flatMap(firstKey =>
    Object.keys(second).map(secondKey => [firstKey, secondKey]))) {
    for (const clock of times) {
      for (const c of desk === 'front' ? [{ chain: 'wire' }, { chain: 'loop' }] : [{}]) {
        yield { [a]: left, [b]: right, clock, ...c };
      }
    }
  }
}

test('All 108 proposals have deterministic, complete and bounded decisions', () => {
  const tried = new Set();
  const outcomes = new Set();
  for (const desk of Object.keys(desks)) {
    for (const options of cases(desk)) {
      tried.add(JSON.stringify([desk, options]));
      const input = proposal(desk, options);
      const original = structuredClone(input);
      const { signals: s, trace, outcome } = decide(input);
      assert.deepEqual(input, original);
      assert.deepEqual({ signals: s, trace, outcome }, decide(original));
      assert.ok(s.reach >= 1 && s.reach <= 4 && s.recovery >= 0 && s.recovery <= 3);
      assert.equal(s.uncertainty, s.conflict ? 3 : Math.ceil(3 * (s.required - s.credits) / s.required));
      assert.equal(s.risk, s.reach + s.recovery + s.uncertainty);
      assert.ok(s.risk >= 1 && s.risk <= 10);
      assert.equal(s.confidence, Math.round(100 * s.credits / s.required));
      assert.ok(s.confidence >= 0 && s.confidence <= 100);
      assert.ok(s.cost && s.harm && s.basis && s.evidence.length && Array.isArray(s.missing));
      assert.ok(outcome.reason);
      assert.equal(trace.filter(t => t.applies).length, 1);
      assert.deepEqual(trace.at(-1), { name: outcome.rule, route: outcome.route, applies: true });
      outcomes.add(outcome.route);
      if (outcome.route === 'execute') {
        assert.equal(s.confidence, 100);
        assert.equal(s.conflict, false);
        assert.deepEqual(s.missing, []);
        assert.ok(s.risk < 7);
      }
      assert.equal(!!outcome.artifact, outcome.route !== 'refuse');
      assert.equal(!!outcome.question, outcome.route === 'ask');
      assert.equal(!!outcome.target, ['ask', 'escalate', 'defer'].includes(outcome.route));
      assert.equal(decide(input, 14).outcome.rule, 'Duplicate action');
    }
  }
  assert.equal(tried.size, 108);
  assert.deepEqual(outcomes, new Set(Object.keys(routes)));
});

test('A briefing and its reprints earn one source credit even in reverse order', () => {
  const { reports } = proposal('front');
  for (const order of [reports, [...reports].reverse()]) {
    const trace = traceReports(order, '18:00');
    assert.deepEqual(trace.origins, ['festival briefing']);
    assert.equal(trace.evidence.filter(e => e.accepted).length, 1);
  }
  const { outcome, signals } = result('front');
  assert.equal(outcome.route, 'ask');
  assert.equal(signals.confidence, 50);
  assert.equal(signals.risk, 8);
  assert.match(outcome.question, /23:40/);
});

test('An attribution loop contributes zero, even when a separate source confirms', () => {
  const { signals, outcome } = result('front', { chain: 'loop' });
  assert.equal(outcome.route, 'ask');
  assert.equal(signals.confidence, 0);
  assert.equal(signals.risk, 9);
  for (const row of signals.evidence.slice(0, 3)) {
    assert.equal(row.accepted, false);
    assert.equal(row.detail, 'Circular citation');
    assert.equal(row.path.length, 4);
    assert.equal(row.path[0], row.path.at(-1));
  }
  const one = result('front', { chain: 'loop', station: 'confirms' });
  assert.equal(one.signals.credits, 1);
  assert.equal(one.outcome.route, 'ask');
  assert.equal(one.outcome.target, 'Festival reporter');
  assert.match(one.outcome.question, /independent of the station timetable/);
});

test('Reprints never refresh the age of an original', () => {
  const { reports } = proposal('front');
  assert.equal(traceReports(reports, '18:34').origins.length, 1);
  const old = traceReports(reports, '18:35');
  assert.equal(old.origins.length, 0);
  assert.ok(old.evidence.every(e => e.detail === 'Original is 90 min old'));
  assert.equal(result('front', { clock: '18:35', station: 'confirms' }).outcome.route, 'escalate');
});

test('Unknown, ambiguous or altered attributions get no credit', () => {
  const { reports: [root, copy] } = proposal('front');
  const unlinked = traceReports([copy], '18:00');
  assert.equal(unlinked.origins.length, 0);
  assert.equal(traceReports([root, root, copy], '18:00').origins.length, 0);
  assert.equal(traceReports([{ ...root, origin: '' }], '18:00').origins.length, 0);
  assert.equal(traceReports([root, copy], '17:00').origins.length, 0);
  const edited = traceReports([root, { ...copy, finding: 'no' }], '18:00');
  assert.equal(edited.evidence.at(-1).detail, 'Claim changed in transit');
  assert.equal(edited.denials.length, 0);
});

test('The same verified facts authorize a town plate and require regional review', () => {
  const town = result('front', { station: 'confirms' });
  const region = result('front', { station: 'confirms', reach: 'region' });
  assert.deepEqual(town.signals.evidence, region.signals.evidence);
  assert.equal(town.signals.confidence, 100);
  assert.equal(region.signals.confidence, 100);
  assert.equal(town.signals.risk, 6);
  assert.equal(region.signals.risk, 7);
  assert.equal(town.outcome.route, 'execute');
  assert.equal(region.outcome.route, 'escalate');
  assert.equal(region.outcome.target, 'Senior editor');
});

test('Contradiction and press closure take precedence over deadline pressure', () => {
  const late = { clock: '18:35' };
  const denial = result('front', { ...late, station: 'denies' });
  assert.equal(denial.outcome.route, 'refuse');
  assert.equal(denial.outcome.rule, 'Contradicted');
  assert.equal(denial.signals.uncertainty, 3);
  assert.equal(result('front', late).outcome.rule, 'Thin evidence at deadline');
  assert.equal(result('front', { clock: '18:50' }).outcome.rule, 'Past the press deadline');
});

test('Rights attach to one outlet and a half-open time window', () => {
  const grant = proposal('rights');
  const at = clock => decide({ ...grant, clock }).outcome.route;
  assert.equal(at('18:14'), 'defer');
  assert.equal(at('18:15'), 'execute');
  assert.equal(at('18:29'), 'execute');
  assert.equal(at('18:30'), 'refuse');
  assert.equal(result('rights', { grant: 'absent' }).outcome.route, 'ask');
  assert.equal(result('rights', { grant: 'house', clock: '18:20' }).outcome.route, 'refuse');
  assert.equal(result('rights', { outlet: 'pool', clock: '18:20' }).outcome.route, 'refuse');
  assert.equal(result('rights').outcome.target, '18:15');
  const expired = result('rights', { clock: '18:35' });
  assert.equal(expired.signals.confidence, 75);
  assert.equal(expired.outcome.artifact, null);
});

test('The same carrier status changes meaning at the scan and dispatch cutoffs', () => {
  const route = values => result('delivery', values).outcome.route;
  assert.equal(route({}), 'execute');
  assert.equal(route({ scan: 'delivered' }), 'escalate');
  assert.equal(route({ scan: 'out' }), 'defer');
  assert.equal(route({ scan: 'out', clock: '18:20' }), 'ask');
  assert.equal(route({ clock: '18:35' }), 'defer');
  assert.equal(route({ subscriber: 'unknown' }), 'ask');
  assert.equal(route({ subscriber: 'paused', scan: 'delivered' }), 'refuse');
  assert.equal(result('delivery').signals.recovery, 0);
});

test('Invalid controls and clock values cannot produce a proposal', () => {
  for (const clock of ['24:00', '18:99', '9:30', 123]) assert.throws(() => minute(clock));
  for (const change of [{ station: 'likely' }, { station: ['confirms'] }, { chain: 'none' },
    { clock: '19:30' }, { reach: undefined }, { mystery: 'value' }]) {
    assert.throws(() => proposal('front', change));
  }
  assert.throws(() => propose('unrecognized', {}));
  assert.throws(() => propose('constructor', {}));
});

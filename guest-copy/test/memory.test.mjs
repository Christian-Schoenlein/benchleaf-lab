import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sample, reconcile, inspect, retrieve, guestCopy, topics, guests, advances, THRESHOLD } from '../memory.mjs'
import { temporaryLedger } from '../ledger.mjs'

const change = (record, action) => reconcile(record, record.guest, record.seen, action, record.revision).record
const room = record => retrieve(record, record.guest, 'room')
const answer = (value, slot = 'stay', topic = 'room') => ({ kind: 'answer', topic, value, slot })
const report = (value, topic = 'room') => ({ kind: 'hint', topic, value })
const later = (record, days) => change(record, { kind: 'return', days })
const clock = (record, days) => reconcile(record, record.guest, record.seen + days).record

test('Rosa gets a question instead of the stronger of two incompatible choices', () => {
  const opening = sample('rosa', 100)
  const decision = room(opening)
  assert.equal(decision.reason, 'conflict')
  assert.equal(decision.assignment, null)
  assert.equal(decision.basis, null)
  assert.deepEqual(decision.considered.map(f => [f.source, f.ageDays, f.confidence, f.scope]), [
    ['guest', 24, 87, 'guest'], ['desk', 0, 46, 'visit']
  ])
  assert.equal(retrieve(opening, 'rosa', 'breakfast').assignment, 'On the terrace')
})

test('Elio’s prior one-stay answer is gone, including from the exported record', () => {
  const current = sample('elio', 100)
  assert.equal(room(current).reason, 'unconfirmed')
  assert.equal(room(current).assignment, null)
  assert.doesNotMatch(JSON.stringify(current), /garden/)
  assert.doesNotMatch(JSON.stringify(guestCopy(current, 'elio')), /garden/)
  assert.equal(room(current).considered.length, 1)
  assert.equal(room(current).considered[0].value, 'sea')
})

test('a visit-specific confirmation masks the usual preference and expires physically', () => {
  const record = sample('rosa', 400)
  const confirmed = change(record, answer('garden'))
  assert.equal(room(confirmed).reason, 'confirmed')
  assert.equal(room(confirmed).assignment, 'No. 4 · Garden view')
  assert.equal(room(confirmed).basis.confidence, 100)
  assert.equal(room(confirmed).masked[0].value, 'sea')
  assert.ok(!confirmed.facts.some(f => f.source === 'desk'))
  const next = later(confirmed, 30)
  assert.equal(room(next).reason, 'offer')
  assert.equal(room(next).basis.confidence, 72)
  assert.equal(room(next).assignment, 'No. 7 · Sea view')
  assert.doesNotMatch(JSON.stringify(next), /garden/)
  assert.doesNotMatch(JSON.stringify(guestCopy(next, 'rosa')), /garden/)
  assert.deepEqual(record, sample('rosa', 400))
})

test('confidence crosses the offer threshold at day 60 and storage expires on day 90', () => {
  const r = change(sample('rosa', 20), answer('garden', 'usual'))
  for (const [age, confidence, reason] of [[0, 99, 'confirmed'], [1, 99, 'offer'],
    [2, 98, 'offer'], [58, 70, 'offer'], [59, 70, 'offer'], [60, 69, 'stale'], [89, 55, 'stale']]) {
    const candidate = room(clock(r, age))
    assert.equal(candidate.considered[0].confidence, confidence)
    assert.equal(candidate.reason, reason)
    assert.equal(candidate.assignment !== null, confidence >= THRESHOLD)
  }
  const gone = clock(r, 90)
  assert.equal(room(gone).reason, 'empty')
  assert.equal(gone.facts.length, 0)
  assert.doesNotMatch(JSON.stringify(gone), /garden|sea|terrace/)
  assert.deepEqual(guestCopy(gone, 'rosa').notes, [])
})

test('desk repetition cannot raise trust or invent durable consent', () => {
  let r = change(sample('rosa', 90), { kind: 'clear' })
  for (let i = 0; i < 80; i++) r = change(r, report('sea'))
  assert.equal(inspect(r).length, 1)
  assert.equal(room(r).reason, 'unconfirmed')
  assert.equal(room(r).considered[0].confidence, 46)
  assert.equal(room(r).assignment, null)
  assert.equal(inspect(later(r, 1)).length, 0)
})

test('a conflicting report after a signed answer reopens the question immediately', () => {
  const base = change(sample('rosa', 4), answer('garden'))
  const reopened = change(base, report('sea'))
  assert.equal(room(reopened).reason, 'conflict')
  assert.equal(room(reopened).basis, null)
  assert.equal(room(reopened).considered.length, 2)
  assert.equal(room(reopened).masked.length, 1)
  const resolved = change(reopened, answer('sea', 'usual'))
  assert.equal(room(resolved).basis.confidence, 99)
  assert.equal(room(resolved).reason, 'confirmed')
  assert.equal(room(resolved).masked.length, 0)
  assert.doesNotMatch(JSON.stringify(resolved), /garden/)
  assert.equal(room(later(resolved, 1)).assignment, 'No. 7 · Sea view')
})

test('a corroborating hint never converts a suggestion into an assignment', () => {
  const current = change(sample('rosa', 50), report('sea'))
  assert.equal(room(current).reason, 'offer')
  assert.equal(room(current).basis.source, 'guest')
  assert.equal(room(current).basis.confidence, 87)
})

test('removing a report and forgetting a whole topic have different effects', () => {
  const base = sample('rosa', 1)
  const one = change(base, { kind: 'forget', topic: 'room', slot: 'hint' })
  assert.equal(room(one).reason, 'offer')
  assert.doesNotMatch(JSON.stringify(one), /garden/)
  const allRoom = change(base, { kind: 'erase', topic: 'room' })
  assert.equal(room(allRoom).reason, 'empty')
  assert.equal(room(allRoom).assignment, null)
  assert.doesNotMatch(JSON.stringify(allRoom), /garden|sea/)
  assert.equal(inspect(allRoom)[0].topic, 'breakfast')
  const gone = change(allRoom, { kind: 'clear' })
  const reloaded = reconcile(JSON.parse(JSON.stringify(gone)), 'rosa', 1)
  assert.equal(reloaded.dirty, false)
  assert.deepEqual(reloaded.record.facts, [])
  assert.deepEqual(Object.keys(reloaded.record).sort(), ['day','facts','guest','revision','seen','visit'])
  assert.deepEqual(guestCopy(reloaded.record, 'rosa'), { guest: 'Rosa', visit: 2, notes: [] })
  assert.deepEqual(inspect(later(gone, 30)), [])
})

test('guest and preference boundaries are enforced during lookup and export', () => {
  const r = sample('rosa', 1)
  assert.throws(() => retrieve(r, 'elio', 'room'))
  assert.throws(() => guestCopy(r, 'elio'))
  assert.throws(() => reconcile(r, 'elio', 1))
  assert.throws(() => change(r, answer('terrace')))
  assert.throws(() => change(r, answer('garden', 'hint')))
  assert.throws(() => change(r, answer('free-form text')))
  assert.throws(() => change(r, { kind: 'return', days: -1 }))
  const mixed = structuredClone(r)
  mixed.facts[0].guest = 'elio'
  assert.throws(() => inspect(mixed))
  const corrupt = structuredClone(r)
  corrupt.facts.at(-1).baseConfidence = 100
  assert.throws(() => inspect(corrupt))
})

test('a stale tab cannot write a previously removed preference back into the guest book', () => {
  const r = sample('rosa', 30)
  const empty = change(r, { kind: 'clear' })
  const raced = reconcile(empty, 'rosa', 30, answer('sea', 'usual'), r.revision)
  assert.equal(raced.stale, true)
  assert.equal(raced.dirty, false)
  assert.deepEqual(raced.record, empty)
  const reset = change(empty, { kind: 'reset' })
  assert.ok(reset.revision > empty.revision)
  assert.equal(reconcile(reset, 'rosa', 30, { kind: 'clear' }, r.revision).stale, true)
})

test('a clock advance commits expiry and rejects an answer from the previous visit', () => {
  const r = change(sample('rosa', 50), answer('garden'))
  const current = reconcile(r, 'rosa', 51, answer('garden', 'usual'), r.revision)
  assert.equal(current.dirty, true)
  assert.equal(current.stale, true)
  assert.equal(room(current.record).basis.value, 'sea')
  assert.doesNotMatch(JSON.stringify(current.record), /garden/)
  const rolledBack = reconcile(current.record, 'rosa', 43)
  assert.equal(rolledBack.dirty, false)
  assert.deepEqual(rolledBack.record, current.record)
})

test('temporary mode isolates guests and closing it destroys its in-memory book', async () => {
  const ledger = temporaryLedger()
  const rosa = (await ledger.transact('rosa')).record
  const elio = (await ledger.transact('elio')).record
  await ledger.transact('rosa', { kind: 'clear' }, rosa.revision)
  assert.equal((await ledger.transact('rosa')).record.facts.length, 0)
  assert.deepEqual((await ledger.transact('elio')).record, elio)
  ledger.close()
  await assert.rejects(ledger.transact('rosa'))
})

test('mixed actions over 4,000 deterministic steps preserve bounded storage and scoped decisions', () => {
  let state = 23
  const draw = values => {
    state = Math.imul(1664525, state) + 1013904223 >>> 0
    return values[(state >>> 8) % values.length]
  }
  const records = new Map(Object.keys(guests).map(guest => [guest, sample(guest, 100)]))
  for (let i = 0; i < 4000; i++) {
    const guest = draw(Object.keys(guests))
    const record = records.get(guest)
    const field = draw(Object.keys(topics))
    const value = draw(Object.keys(topics[field].choices))
    const action = draw([
      answer(value, 'usual', field), answer(value, 'stay', field), report(value, field),
      { kind: 'erase', topic: field }, { kind: 'return', days: draw(advances) }, { kind: 'clear' }
    ])
    const next = change(record, action)
    records.set(guest, next)
    assert.equal(next.revision, record.revision + 1)
    assert.ok(next.facts.length <= 6)
    for (const fact of guestCopy(next, guest).notes) {
      assert.equal(fact.guest, guest)
      assert.ok(fact.ageDays >= 0 && fact.ageDays < 90)
      if (fact.scope === 'visit') assert.equal(fact.issuedOnVisit, next.visit)
    }
    for (const topic of Object.keys(topics)) {
      const result = retrieve(next, guest, topic)
      if (!result.assignment) assert.equal(result.basis, null)
      else {
        assert.equal(result.basis.source, 'guest')
        assert.ok(result.basis.confidence >= THRESHOLD)
        assert.ok(result.considered.every(f => f.value === result.basis.value))
      }
    }
  }
})

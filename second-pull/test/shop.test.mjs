import test from 'node:test'
import assert from 'node:assert/strict'
import { booking, dispatch, estimate, nextJob, stockroom } from '../agents.mjs'
import { canTest, compare, opening, replay, step } from '../week.mjs'
import { findJob, pull, totals } from '../records.mjs'
import { END, requests, time } from '../orders.mjs'

const rows = (state, kind) => state.journal.filter(row => row.kind === kind)

function week({ seed = 1, answers = ['take', 'pass'], faultAt = [] } = {}) {
  const actions = []
  let state = opening(seed)
  const advance = action => {
    state = step(state, action)
    actions.push(action)
  }
  let i = 0
  while (state.at < END) {
    if (state.inbox) advance(answers[i++])
    else {
      if (faultAt.includes(state.at) && canTest(state)) advance('test')
      advance('hour')
    }
  }
  return { state, actions }
}

function reconcile(s) {
  const posted = new Set()
  const hours = new Set()
  let stock = 0
  let costs = 0
  let revenue = 0
  let lastTime = 0
  const completed = new Map()
  s.journal.forEach((row, i) => {
    assert.equal(row.id, i + 1)
    assert.ok(row.at >= lastTime && row.at <= s.at)
    lastTime = row.at
    stock += row.sheets
    costs += row.cost
    revenue += row.revenue
    assert.ok(stock >= 0)
    if (row.kind === 'pull') {
      assert.equal(row.sheets, -100)
      assert.ok(!posted.has(row.token))
      assert.ok(!hours.has(row.at))
      posted.add(row.token)
      hours.add(row.at)
      completed.set(row.job, (completed.get(row.job) || 0) + 1)
    }
    if (row.revenue) assert.equal(row.kind, 'shipment')
  })
  assert.equal(stock, s.stock)
  assert.equal(posted.size + Number(!!s.lease), s.serial)
  assert.equal(totals(s).profit, revenue - costs)
  assert.equal(totals(s).revenue, revenue)
  assert.equal(totals(s).costs, costs)
  for (const job of s.jobs) {
    assert.ok(job.remaining >= 0)
    assert.equal(job.lots - job.remaining, completed.get(job.id) || 0)
    const sales = rows(s, 'shipment').filter(row => row.job === job.id)
    assert.equal(sales.length, Number(job.stage === 'sent'))
    if (job.stage === 'sent') {
      assert.equal(job.remaining, 0)
      assert.equal(job.shipped, job.ready)
      assert.equal(sales[0].revenue, job.shipped <= job.due ? job.price : Math.round(job.price * .75))
    }
    if (job.stage === 'passed') assert.equal(job.lots, job.remaining)
  }
  const gone = new Set(s.jobs.filter(job => job.shipped > job.due).map(job => job.client))
  assert.equal(s.lost.length, gone.size)
  assert.deepEqual(new Set(s.lost), gone)
}

test('the first pull consumes real inventory and does not book an early sale', () => {
  const s = opening()
  assert.equal(s.stock, 200)
  assert.deepEqual(s.delivery, { at: 2, sheets: 400 })
  assert.equal(s.jobs[0].stage, 'drying')
  assert.equal(totals(s).revenue, 0)
  assert.equal(totals(s).costs, 40 + 6)
  assert.equal(totals(s).backlog, 4)
  const next = step(s, 'hour')
  assert.equal(next.jobs[0].stage, 'sent')
  assert.equal(totals(next).revenue, s.jobs[0].price)
  assert.equal(next.jobs[1].remaining, 1)
  assert.deepEqual(s, opening())
})

test('an escalation freezes the clock until an explicit answer', () => {
  const paused = replay(1, ['hour', 'hour', 'hour']).at(-1)
  assert.equal(time(paused.at), 'Mon 12:00')
  assert.deepEqual(paused.inbox, { job: 6, finish: 5, impact: [{ id: 3, before: 4, after: 6 }], direct: 76 })
  assert.throws(() => step(paused, 'hour'))
  assert.throws(() => step(paused, 'test'))
  const take = step(paused, 'take')
  const pass = step(paused, 'pass')
  assert.equal(take.at, pass.at)
  assert.equal(take.latest, 6)
  assert.equal(pass.latest, 3)
  assert.equal(findJob(pass, 6).stage, 'passed')
  assert.throws(() => step(take, 'take'))
  assert.equal(rows(take, 'decision').length, 1)
  assert.equal(paused.jobs.at(-1).stage, 'inbox')
})

test('the actual schedule agrees with an undisturbed deadline forecast', () => {
  const s = replay(1, ['hour', 'hour', 'hour']).at(-1)
  const { impact, finish } = estimate(s, findJob(s, s.inbox.job))
  const yes = week().state
  const no = week({ answers: ['pass', 'pass'] }).state
  assert.equal(findJob(yes, 6).shipped, finish)
  for (const promise of impact) {
    assert.equal(findJob(yes, promise.id).shipped, promise.after)
    assert.equal(findJob(no, promise.id).shipped, promise.before)
  }
  assert.equal(rows(yes, 'lost')[0].job, 11)
  assert.equal(findJob(no, 11).stage, 'sent')
  assert.equal(rows(yes, 'shipment').find(event => event.job === 3).revenue, 101)
  assert.ok(totals(yes).lost > totals(no).lost)
})

test('the deadline policy uses ink only as a tie breaker', () => {
  const a = { id: 1, due: 4, ink: 'red', rush: false }
  const b = { id: 2, due: 4, ink: 'blue', rush: false }
  assert.equal(nextJob([a, b], 'blue'), b)
  a.rush = true
  assert.equal(nextJob([a, b], 'blue'), a)
  b.due--
  assert.equal(nextJob([a, b], 'red'), b)
})

test('Booking rejects a thin quote and an infeasible order independently', () => {
  const s = opening()
  s.at = 13
  booking.inspect(s)
  assert.equal(s.journal.at(-1).kind, 'margin')
  const backedUp = opening()
  backedUp.jobs[1].remaining = 12
  backedUp.at = 1
  booking.inspect(backedUp)
  assert.equal(backedUp.journal.at(-1).kind, 'capacity')
})

test('Stockroom covers a shortage once and tracks a delivery only once', () => {
  const s = opening()
  s.stock = 0
  stockroom.provision(s)
  stockroom.provision(s)
  assert.equal(s.stock, 100)
  assert.equal(rows(s, 'express').length, 1)
  assert.equal(rows(s, 'ordered').length, 1)
  s.at = 2
  stockroom.receive(s)
  stockroom.receive(s)
  assert.equal(s.stock, 500)
  assert.equal(s.delivery, null)
})

test('crash between claim and count leaves a fenced, unspent reservation', () => {
  const base = opening()
  const armed = step(base, 'test')
  assert.equal(canTest(armed), false)
  const down = step(armed, 'hour')
  assert.equal(down.stock, base.stock)
  assert.equal(down.lease.owner, 'press')
  assert.equal(down.lease.job, 2)
  assert.equal(rows(down, 'pull').length, 1)
  assert.equal(down.jobs[1].remaining, 2)
  assert.equal(down.inbox, null)
  dispatch.audit(down)
  assert.ok(down.lease)
  assert.throws(() => pull(down, 'dispatch', down.lease.token))
  assert.throws(() => pull(down, 'press', 0))
  const covered = step(down, 'hour')
  assert.equal(covered.inbox, null)
  assert.equal(covered.lease, null)
  assert.equal(covered.stock, 500)
  assert.equal(covered.jobs[1].remaining, 1)
  assert.equal(covered.incident.covered, 2)
  assert.equal(rows(covered, 'pull').at(-1).actor, 'dispatch')
  assert.equal(rows(covered, 'pull').at(-1).token, down.lease.token)
  const beforeRetry = structuredClone(covered)
  dispatch.audit(covered)
  assert.throws(() => pull(covered, 'press', down.lease.token))
  assert.deepEqual(covered, beforeRetry)
  const restored = step(step(covered, 'hour'), 'pass')
  assert.equal(restored.incident.back, 3)
  assert.equal(rows(restored, 'pull').at(-1).actor, 'press')
  reconcile(restored)
})

test('the default outage self-corrects between human decisions', () => {
  const { state } = week()
  assert.equal(state.incident.at, 9)
  assert.equal(state.incident.covered, 10)
  assert.equal(state.incident.back, 11)
  assert.equal(state.jobs[6].shipped, 11)
  assert.deepEqual(rows(state, 'decision').map(r => r.at), [3, 26])
  assert.equal(rows(state, 'takeover').length, 1)
  assert.equal(rows(state, 'test').length, 0)
  reconcile(state)
})

test('a command stream reproduces every frame including decisions and outages', () => {
  const { state, actions } = week({ seed: 33, faultAt: [0, 7, 18, 30] })
  const frames = replay(33, JSON.parse(JSON.stringify(actions)))
  assert.deepEqual(frames.at(-1), state)
  frames.forEach(reconcile)
  assert.deepEqual(frames[0], opening(33))
  assert.throws(() => step(state, 'hour'))
  assert.equal(time(40), 'Fri 17:00')
  assert.equal(time(32), 'Fri 09:00')
})

test('counterfactual replay changes the intended answer and preserves live history', () => {
  const input = { answers: ['take', 'pass'], faultAt: [0] }
  const { actions, state } = week(input)
  const original = JSON.stringify(actions)
  const other = compare(1, actions, 6)
  assert.deepEqual(other, week({ ...input, answers: ['pass', 'pass'] }).state)
  assert.equal(JSON.stringify(actions), original)
  assert.deepEqual(replay(1, actions).at(-1), state)
  assert.notEqual(totals(state).profit, totals(other).profit)
})

test('saved commands are validated and bounded', () => {
  for (const value of [-1, 0, 'foo', 3.5, 1_000_000]) assert.throws(() => opening(value))
  for (const actions of [false, null, {}, ['take'], ['test', 'test'], [123], Array(91).fill('hour')]) {
    assert.throws(() => replay(1, actions))
  }
})

test('independent order draws and mixed failures preserve all accounting identities', () => {
  const variants = new Set()
  for (let seed = 1; seed <= 72; seed++) {
    const answers = [seed % 2 ? 'pass' : 'take', seed % 4 < 2 ? 'pass' : 'take']
    const faultAt = Array.from({ length: 10 }, (_, i) => i * 4 + seed % 4)
    const { state } = week({ seed, answers, faultAt })
    reconcile(state)
    assert.equal(state.jobs.length, requests(seed).length)
    assert.equal(state.inbox, null)
    assert.equal(state.lease, null)
    assert.equal(rows(state, 'outage').length, rows(state, 'takeover').length)
    assert.equal(rows(state, 'decision').length, 2)
    variants.add(totals(state).profit)
  }
  assert.ok(variants.size >= 50)
})

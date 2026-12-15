import { booking, dispatch, press, stockroom } from './agents.mjs'
import { END } from './orders.mjs'
import { entry, totals, unprinted } from './records.mjs'

export function opening(seed = 1) {
  if (!Number.isInteger(seed) || seed < 1 || seed > 999999) throw new Error('Invalid order set.')
  const shop = {
    seed, at: 0, jobs: [], journal: [], lost: [], stock: 0, delivery: null,
    inbox: null, armed: false, incident: null, lease: null, serial: 0,
    ink: null, lastPull: -1, latest: null
  }
  entry(shop, 'stock', 'opening', 'Opened with 300 sheets',
    'Opening stock is charged as each sheet goes through the press.', null, { sheets: 300 })
  startHour(shop)
  return shop
}

function startHour(shop) {
  dispatch.ship(shop)
  stockroom.receive(shop)
  dispatch.audit(shop)
  if (shop.at === END) {
    const score = totals(shop)
    entry(shop, 'dispatch', 'close', 'Closed the shop',
      score.shipped + ' jobs left the shop. ' + score.backlog + ' carry over with no booked revenue.')
    return
  }
  booking.inspect(shop)
  if (!shop.inbox) finishHour(shop)
}

function finishHour(shop) {
  stockroom.provision(shop)
  press.print(shop)
}

export function canTest(shop) {
  return !shop.inbox && !shop.armed && shop.at < END - 3 && unprinted(shop) > 0 &&
    (!shop.incident || shop.incident.back !== null)
}

export function step(previous, action) {
  const shop = structuredClone(previous)
  if (action === 'test' && canTest(shop)) {
    shop.armed = true
    entry(shop, 'owner', 'test', 'Scheduled a press outage',
      'The next reservation will lose its worker before the count is posted.')
  } else if (action === 'hour' && !shop.inbox && shop.at < END) {
    shop.at++
    startHour(shop)
  } else if (shop.inbox && (action === 'take' || action === 'pass')) {
    booking.decide(shop, action === 'take')
    finishHour(shop)
  } else {
    throw new Error('That action does not match the shop clock.')
  }
  return shop
}

export function replay(seed, actions) {
  if (!Array.isArray(actions) || actions.length > 90) throw new Error('Invalid week log.')
  const frames = [opening(seed)]
  for (const action of actions) frames.push(step(frames.at(-1), action))
  return frames
}

// Re-run on the same fixtures, changing one decision and retaining outage requests by hour.
export function compare(seed, actions, changedJob) {
  const baseline = replay(seed, actions)
  const choices = new Map()
  const tests = new Set()
  actions.forEach((action, i) => {
    const prior = baseline[i]
    if (action === 'test') tests.add(prior.at)
    if (prior.inbox) choices.set(prior.inbox.job, action)
  })
  let shop = opening(seed)
  while (shop.at < END) {
    if (shop.inbox) {
      const id = shop.inbox.job
      let action = choices.get(id)
      if (!action) throw new Error('Comparison needs a completed week.')
      if (id === changedJob) action = action === 'take' ? 'pass' : 'take'
      shop = step(shop, action)
    } else {
      if (tests.has(shop.at) && canTest(shop)) shop = step(shop, 'test')
      shop = step(shop, 'hour')
    }
  }
  return shop
}

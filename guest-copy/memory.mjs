// The inn accepts a deliberately small vocabulary. No arbitrary guest text is persisted.
export const guests = Object.freeze({ rosa: 'Rosa', elio: 'Elio' })
export const topics = Object.freeze({
  room: {
    title: 'Room',
    choices: { sea: 'Sea view', garden: 'Garden view' },
    offers: { sea: 'No. 7 · Sea view', garden: 'No. 4 · Garden view' }
  },
  breakfast: {
    title: 'Breakfast',
    choices: { terrace: 'On the terrace', tray: 'In my room' },
    offers: { terrace: 'On the terrace', tray: 'In your room' }
  }
})

export const EXPIRY = 90
export const THRESHOLD = 70
export const sources = {
  usual: { source: 'guest', scope: 'guest', baseConfidence: 99 },
  stay: { source: 'guest', scope: 'visit', baseConfidence: 100 },
  hint: { source: 'desk', scope: 'visit', baseConfidence: 46 }
}
export const advances = [1, 30, 60, 100]
export const today = () => Math.floor(Date.now() / 86400000)

function requireRule(value) {
  if (!value) throw new Error('Unrecognized guest record or action.')
}

function isDay(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function checkChoice(topic, value) {
  requireRule(Object.hasOwn(topics, topic) && Object.hasOwn(topics[topic].choices, value))
}

export function validate(record, guest = record.guest) {
  requireRule(Object.hasOwn(guests, guest) && record.guest === guest)
  requireRule(isDay(record.day) && isDay(record.seen) && isDay(record.visit) && isDay(record.revision))
  requireRule(Array.isArray(record.facts))
  const slots = new Set()
  for (const fact of record.facts) {
    checkChoice(fact.topic, fact.value)
    requireRule(fact.guest === guest && Object.hasOwn(sources, fact.slot))
    requireRule(isDay(fact.day) && fact.day <= record.day && isDay(fact.visit) && fact.visit <= record.visit)
    const source = sources[fact.slot]
    requireRule(fact.scope === source.scope && fact.source === source.source &&
      fact.baseConfidence === source.baseConfidence)
    const key = fact.topic + '/' + fact.slot
    requireRule(!slots.has(key))
    slots.add(key)
  }
}

function write(record, topic, value, slot) {
  checkChoice(topic, value)
  requireRule(Object.hasOwn(sources, slot))
  const { guest, day, visit } = record
  // A current answer supersedes current hints. Only an explicit durable answer
  // can replace a durable preference. A hint can replace only another hint.
  const keep = f => {
    if (f.topic !== topic) return true
    if (slot === 'usual') return false
    return slot === 'hint' ? f.slot !== 'hint' : f.slot === 'usual'
  }
  record.facts = record.facts.filter(keep)
  record.facts.push({ guest, topic, value, slot, day, visit, ...sources[slot] })
}

function active(record, fact) {
  if (fact.guest !== record.guest) return false
  if (fact.scope === 'visit') return record.visit === fact.visit && record.day === fact.day
  return record.day - fact.day < EXPIRY
}

function checkout(record, days) {
  record.day += days
  record.visit++
  record.facts = record.facts.filter(fact => active(record, fact))
}

export function sample(guest, seen) {
  requireRule(Object.hasOwn(guests, guest) && isDay(seen))
  const record = { guest, day: 0, visit: 1, revision: 1, seen, facts: [] }
  if (guest === 'rosa') {
    write(record, 'room', 'sea', 'usual')
    write(record, 'breakfast', 'terrace', 'usual')
    checkout(record, 24)
    write(record, 'room', 'garden', 'hint')
  } else {
    write(record, 'room', 'garden', 'stay')
    write(record, 'breakfast', 'tray', 'usual')
    checkout(record, 24)
    write(record, 'room', 'sea', 'hint')
  }
  return record
}

function change(record, action) {
  const { topic, value, slot } = action
  switch (action.kind) {
    case 'answer':
      requireRule(slot === 'usual' || slot === 'stay')
      write(record, topic, value, slot)
      break
    case 'hint':
      write(record, topic, value, 'hint')
      break
    case 'forget':
      requireRule(record.facts.some(f => f.topic === topic && f.slot === slot))
      record.facts = record.facts.filter(f => f.topic !== topic || f.slot !== slot)
      break
    case 'erase':
      requireRule(Object.hasOwn(topics, topic))
      record.facts = record.facts.filter(f => f.topic !== topic)
      break
    case 'clear':
      record.facts = []
      break
    case 'return':
      requireRule(advances.includes(action.days))
      checkout(record, action.days)
      break
    case 'reset':
      Object.assign(record, sample(record.guest, record.seen), { revision: record.revision })
      break
    default: throw new Error('Unknown action.')
  }
}

// Called inside the same read/write transaction as the version check and final put.
// If the clock advanced, save the cleanup but do not apply a decision from yesterday.
export function reconcile(saved, guest, now, action = null, expected = null) {
  validate(saved, guest)
  requireRule(isDay(now))
  const record = structuredClone(saved)
  let dirty = false
  if (now > record.seen) {
    checkout(record, now - record.seen)
    record.seen = now
    dirty = true
  }
  const eligible = record.facts.filter(f => active(record, f))
  if (eligible.length !== record.facts.length) {
    record.facts = eligible
    dirty = true
  }
  const stale = Boolean(action && (dirty || expected !== saved.revision))
  if (action && !stale) {
    change(record, action)
    dirty = true
  }
  if (dirty) record.revision++
  validate(record, guest)
  return { record, dirty, stale }
}

export function inspect(record, guest = record.guest) {
  validate(record, guest)
  return record.facts.filter(f => active(record, f)).map(f => {
    const age = record.day - f.day
    return {
      guest, topic: f.topic, value: f.value, slot: f.slot, source: f.source,
      scope: f.scope, issuedOnVisit: f.visit, ageDays: age,
      confidence: f.baseConfidence - Math.floor(age / 2),
      expiresInDays: f.scope === 'guest' ? EXPIRY - age : 1
    }
  })
}

export function retrieve(record, guest, topic) {
  requireRule(Object.hasOwn(topics, topic))
  const facts = inspect(record, guest).filter(f => f.topic === topic)
  const override = facts.some(f => f.slot === 'stay')
  const considered = facts.filter(f => !(override && f.slot === 'usual'))
  const best = considered.find(f => f.source === 'guest') ?? considered[0]
  const conflict = new Set(considered.map(f => f.value)).size > 1
  const reason = !best ? 'empty' : conflict ? 'conflict' :
    best.source === 'desk' ? 'unconfirmed' : best.confidence < THRESHOLD ? 'stale' :
    best.issuedOnVisit === record.visit ? 'confirmed' : 'offer'
  const allowed = reason === 'confirmed' || reason === 'offer'
  return {
    topic, reason, considered,
    masked: facts.filter(f => !considered.includes(f)),
    basis: allowed ? best : null,
    assignment: allowed ? topics[topic].offers[best.value] : null
  }
}

// No change history, cached assignment or previous guest goes into a copy.
export function guestCopy(record, guest) {
  return {
    guest: guests[guest], visit: record.visit,
    notes: inspect(record, guest)
  }
}

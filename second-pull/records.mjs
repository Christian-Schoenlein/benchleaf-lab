import { dollars } from './orders.mjs'

export function entry(shop, actor, kind, title, detail, job, amounts = {}) {
  const row = {
    id: shop.journal.length + 1, at: shop.at, actor, kind, title, detail,
    job: job?.id ?? null, cost: 0, revenue: 0, sheets: 0, ...amounts
  }
  shop.journal.push(row)
  shop.stock += row.sheets
  return row
}

export const waiting = shop => shop.jobs.filter(job => job.stage === 'queued')
export const unprinted = shop => waiting(shop).reduce((n, job) => n + job.remaining, 0)
export const findJob = (shop, id) => shop.jobs.find(job => job.id === id)

export function totals(shop) {
  const sum = key => shop.journal.reduce((n, row) => n + row[key], 0)
  const count = stage => shop.jobs.filter(job => job.stage === stage).length
  const shipped = count('sent')
  const late = shop.jobs.filter(job => job.shipped > job.due).length
  const revenue = sum('revenue')
  const costs = sum('cost')
  return {
    revenue, costs, profit: revenue - costs, backlog: count('queued') + count('drying'),
    shipped, onTime: shipped - late, late, lost: shop.lost.length, passed: count('passed')
  }
}

// A successful pull is a single write. A stale caller cannot spend paper or ink again.
export function pull(shop, owner, token) {
  const lease = shop.lease
  if (!lease || lease.token !== token || lease.owner !== owner || shop.lastPull === shop.at) {
    throw new Error('The press reservation is no longer valid.')
  }
  const job = findJob(shop, lease.job)
  if (shop.stock < 100 || job.stage !== 'queued' || job.remaining < 1) {
    throw new Error('The batch is missing its paper or its open order.')
  }
  const change = job.ink !== shop.ink
  const cost = change ? 40 : 28
  shop.ink = job.ink
  shop.lastPull = shop.at
  shop.latest = job.id
  shop.lease = null
  job.remaining--
  if (job.remaining === 0) {
    job.stage = 'drying'
    job.ready = shop.at + 1
  }
  const count = (job.lots - job.remaining) * 100
  entry(shop, owner, 'pull',
    owner === 'dispatch' ? 'Covered the press for ' + job.name : 'Printed 100 for ' + job.name,
    (owner === 'dispatch' ? 'Reclaimed reservation ' + token + ' after the missed count. ' : '') +
    count + ' of ' + job.lots * 100 + ' printed. ' +
    (change ? 'Changed to ' + job.ink + ' ink for $12. ' : 'Kept the ' + job.ink + ' ink. ') +
    'This pull cost ' + dollars(cost) + '. ' +
    (job.remaining ? job.remaining * 100 + ' sheets still due.' : 'The stack dries for one shop hour.'),
    job, { cost, sheets: -100, token })
}

import { END, dollars, requests, time } from './orders.mjs'
import { entry, findJob, pull, unprinted, waiting } from './records.mjs'

// A shared scheduling policy lets Booking quote against the same constraints as Press.
// Deadlines come first. Resolve ties by rush permission, then minimize ink changes.
export function nextJob(jobs, ink) {
  return [...jobs].sort((a, b) => a.due - b.due || Number(b.rush) - Number(a.rush) ||
    Number(b.ink === ink) - Number(a.ink === ink) || a.id - b.id)[0]
}

function forecast(shop, extra) {
  const queue = waiting(shop).map(j => ({ ...j }))
  if (extra) queue.push({ ...extra })
  let ink = shop.ink
  let cursor = shop.at + Number(shop.lastPull === shop.at)
  const finish = new Map()
  while (queue.length) {
    const job = nextJob(queue, ink)
    ink = job.ink
    cursor++
    if (--job.remaining === 0) {
      finish.set(job.id, cursor)
      queue.splice(queue.indexOf(job), 1)
    }
  }
  return finish
}

export function estimate(shop, job) {
  const before = forecast(shop)
  const after = forecast(shop, job)
  const impact = waiting(shop)
    .filter(j => after.get(j.id) > Math.max(j.due, before.get(j.id)))
    .map(j => ({ id: j.id, before: before.get(j.id), after: after.get(j.id) }))
  return { finish: after.get(job.id), impact, direct: job.lots * 28 + 12 + 8 }
}

export const booking = {
  inspect(shop) {
    for (const job of requests(shop.seed).filter(r => r.at === shop.at)) {
      shop.jobs.push(job)
      const offer = estimate(shop, job)
      const reason = shop.lost.includes(job.client) ? 'lost' :
        job.price - offer.direct < 25 ? 'margin' :
        offer.finish > job.due || offer.impact.length ? 'capacity' : null
      if (job.rush && reason !== 'lost') {
        // Only one rush invitation can arrive per hour in this catalogue.
        job.stage = 'inbox'
        shop.inbox = { job: job.id, ...offer }
        entry(shop, 'booking', 'escalation', 'Rush request from ' + job.client,
          job.name + ' needs your permission to jump the queue. Quoted ' +
          dollars(job.price) + ' for ' + job.lots * 100 + ' by ' + time(job.due) + '.', job)
      } else if (reason) {
        job.stage = 'passed'
        const why = {
          lost: 'This client left after a late order. Their repeat business is gone.',
          margin: 'The quote leaves less than the $25 minimum after one setup and direct costs.',
          capacity: 'The schedule cannot fit this job without breaking a promise.'
        }
        entry(shop, 'booking', reason, (reason === 'lost' ? 'Lost ' + dollars(job.price) + ' repeat for ' : 'Passed on ') + job.name,
          why[reason] + ' The offer was ' + dollars(job.price) + '.', job)
      } else {
        job.stage = 'queued'
        entry(shop, 'booking', 'booked', 'Booked ' + job.name + ' for ' + dollars(job.price),
          job.lots * 100 + ' prints for ' + job.client + '. The current queue fits the ' +
          time(job.due) + ' promise with at least $25 left after direct costs.', job)
      }
    }
  },
  decide(shop, yes) {
    const job = findJob(shop, shop.inbox.job)
    job.stage = yes ? 'queued' : 'passed'
    job.approved = yes
    entry(shop, 'owner', 'decision', (yes ? 'Took ' : 'Declined ') + job.name,
      yes ? 'You authorized the rush at ' + dollars(job.price) + '. Press will use the revised schedule.' :
      'You kept the existing print queue. No cost or sale was recorded.', job)
    shop.inbox = null
  }
}

export const stockroom = {
  receive(shop) {
    if (shop.delivery && shop.delivery.at <= shop.at) {
      const { sheets } = shop.delivery
      shop.delivery = null
      entry(shop, 'stock', 'receipt', 'Received ' + sheets + ' sheets',
        'Added the delivery to the shared paper count. Delivery fees were booked at order time.',
        null, { sheets })
    }
  },
  provision(shop) {
    const demand = Math.min(unprinted(shop), END - shop.at)
    if (!demand) return
    if (shop.stock < 100) {
      entry(shop, 'stock', 'express', 'Found 100 sheets locally',
        'Paid $24 for express delivery to prevent a missed pull. Paper is expensed when used.',
        null, { cost: 24, sheets: 100 })
    }
    const target = Math.min(4, demand) * 100
    if (!shop.delivery && shop.stock < target && shop.at + 2 < END) {
      shop.delivery = { at: shop.at + 2, sheets: 400 }
      entry(shop, 'stock', 'ordered', 'Ordered 400 sheets',
        'Only ' + shop.stock + ' left against ' + target + ' needed soon. Paid $6 for delivery by ' +
        time(shop.delivery.at) + '.', null, { cost: 6 })
    }
  }
}

export const press = {
  print(shop) {
    const incident = shop.incident
    if (incident && incident.back == null) {
      if (shop.at < incident.at + 2) return
      incident.back = shop.at
      entry(shop, 'press', 'restored', 'Press is back on duty',
        'Checked the shared count before restarting. The covered batch will not print again.',
        findJob(shop, incident.job))
    }
    if (shop.lastPull === shop.at || !unprinted(shop)) return
    const job = nextJob(waiting(shop), shop.ink)
    shop.lease = { token: ++shop.serial, owner: 'press', job: job.id, at: shop.at }
    if (shop.armed || (!incident && shop.at >= 9 && shop.at < END - 2)) {
      // The worker stops between claiming a lot and committing a count.
      // No stock movement, retry or call to Dispatch occurs on this path.
      shop.armed = false
      shop.incident = { ...shop.lease, covered: null, back: null }
      entry(shop, 'press', 'outage', 'Press went offline',
        'Reservation ' + shop.serial + ' for ' + job.name +
        ' has no print count. No ink or paper was charged.', job)
      return
    }
    pull(shop, 'press', shop.lease.token)
  }
}

export const dispatch = {
  audit(shop) {
    const lease = shop.lease
    if (!lease || lease.owner !== 'press' || lease.at >= shop.at) return
    const job = findJob(shop, lease.job)
    entry(shop, 'dispatch', 'takeover', 'Reclaimed ' + job.name,
      'A shop hour passed without a count. I checked the unspent paper and took reservation ' +
      lease.token + ' so the order can move.', job)
    lease.owner = 'dispatch'
    pull(shop, 'dispatch', lease.token)
    shop.incident.covered = shop.at
  },
  ship(shop) {
    for (const job of shop.jobs.filter(j => j.stage === 'drying' && j.ready <= shop.at)) {
      job.shipped = shop.at
      job.stage = 'sent'
      const late = shop.at > job.due
      const revenue = late ? Math.round(job.price * 0.75) : job.price
      entry(shop, 'dispatch', 'shipment', 'Shipped ' + job.name + ' for ' + dollars(revenue),
        (late ? 'Missed ' + time(job.due) + '. Applied a 25% discount to the nearest dollar. ' :
          'Met the ' + time(job.due) + ' deadline. ') + 'Packing cost $8.',
        job, { cost: 8, revenue })
      if (late && !shop.lost.includes(job.client)) {
        shop.lost.push(job.client)
        entry(shop, 'dispatch', 'churn', job.client + ' left',
          'Late delivery cost us this client. Future offers from them will be lost.', job)
      }
    }
  }
}

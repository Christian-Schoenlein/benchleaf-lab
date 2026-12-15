import { print } from './art.mjs'
import { days, day, dollars, END, hour, time } from './orders.mjs'
import { findJob, totals } from './records.mjs'
import { compare } from './week.mjs'
import { icon, roles, stamp } from './marks.mjs'

const when = tick => tick > END ? 'next week' : time(tick)
const plural = (n, term) => n + ' ' + term + (n === 1 ? '' : 's')
const items = pairs => `<dl>${pairs.map(([label, amount]) =>
  `<div><dt>${label}</dt><dd>${amount}</dd></div>`).join('')}</dl>`
const openButton = (label, action) => `<button data-do="${action}" class="quiet">${label}${icon('arrow', 16)}</button>`

export function record(shop, row) {
  const caution = ['churn', 'outage', 'lost'].includes(row.kind)
  return `<button class="record${caution ? ' caution' : ''}" data-do="event-${row.id}">
    ${stamp(row.actor)}
    <span class="entry"><b>${roles[row.actor]}</b><span>${row.title}</span></span>
    <time>${day(row.at) === day(shop.at) ? hour(row.at) : time(row.at)}</time>
  </button>`
}

const jobButton = job => {
  const text = {
    inbox: 'Your call',
    queued: job.remaining * 100 + ' left',
    drying: 'Drying',
    passed: job.approved === false ? 'Declined' : 'Passed',
    sent: job.shipped > job.due ? 'Sent late' : 'Sent'
  }[job.stage]
  return `<button class="job" data-do="job-${job.id}">${print(job.art)}
    <span><b>${job.name}</b><small>#${job.id} · ${job.lots * 100} by ${time(job.due)}</small></span>
    <strong>${text}</strong>${icon('arrow', 16)}</button>`
}

function story(shop, id) {
  const row = shop.journal[id - 1]
  const job = findJob(shop, row.job)
  const lines = [
    ['Shop clock', time(row.at)], ['Journal entry', '#' + row.id],
    ...(row.revenue ? [['Revenue', dollars(row.revenue)]] : []),
    ...(row.cost ? [['Cost', dollars(row.cost)]] : []),
    ...(row.sheets ? [['Paper', (row.sheets > 0 ? '+' : '') + row.sheets + ' sheets']] : [])
  ]
  return [roles[row.actor], `<div class="event-lead">${stamp(row.actor)}<h3>${row.title}</h3></div>
    <p>${row.detail}</p>${items(lines)}
    ${job ? '<h3>Linked job</h3>' + jobButton(job) : ''}`]
}

function jobRecord(shop, id) {
  const job = findJob(shop, id)
  const rows = shop.journal.filter(event => event.job === job.id)
  const sale = rows.find(row => row.kind === 'shipment')
  const cost = rows.reduce((acc, row) => acc + row.cost, 0)
  return ['Job #' + job.id, `<div class="job-lead">${print(job.art)}
    <div><h3>${job.name}</h3><p>${job.client}</p>
    <p>${job.lots * 100} sheets<br>Final ink in ${job.ink}<br>Due ${time(job.due)}</p></div></div>
    ${items([
      ['Original quote', dollars(job.price)],
      ['Printed', (job.lots - job.remaining) * 100 + ' / ' + job.lots * 100],
      ['Direct costs so far', dollars(cost)],
      ['Revenue booked', dollars(sale?.revenue || 0)]
    ])}
    <h3>Job history</h3>${rows.map(row => record(shop, row)).join('')}`]
}

function ledger(shop) {
  const score = totals(shop)
  const sum = type => shop.journal.filter(r => r.kind === type).reduce((n, r) => n + r.cost, 0)
  const ledgerRows = shop.journal.filter(event => event.cost || event.revenue).reverse()
  return ['Shop ledger', `
    <p>Simulated dollars through ${time(shop.at)}. Sales count at dispatch. Costs count as we work, including unfinished jobs.</p>
    ${items([
      ['Sales after late discounts', dollars(score.revenue)],
      ['Printing and setups', '−' + dollars(sum('pull'))],
      ['Delivery fees', '−' + dollars(sum('ordered') + sum('express'))],
      ['Packing', '−' + dollars(sum('shipment'))],
      ['Operating profit', dollars(score.profit)]
    ])}
    <h3>Transactions</h3>
    <p>Each shipment includes an $8 packing cost.</p>
    ${ledgerRows.map(row => `<button class="transaction" data-do="event-${row.id}">
      <span><b>${row.title}</b><small>${time(row.at)} · ${roles[row.actor]}</small></span>
      <strong>${row.revenue > 0 ? '+' : ''}${dollars(row.revenue - row.cost)}</strong></button>`).join('')}`]
}

function jobs(shop) {
  const groups = [
    ['Awaiting your call', ['inbox']], ['Open', ['queued', 'drying']],
    ['Shipped', ['sent']], ['Passed or lost', ['passed']]
  ]
  return ['Job book', groups.map(([title, stages]) => {
    const list = shop.jobs.filter(job => stages.includes(job.stage)).sort((a, b) => a.due - b.due)
    if (list.length === 0 && title !== 'Open') return ''
    return `<h3>${title} (${list.length})</h3>${list.map(jobButton).join('') ||
      '<p>All caught up. Every accepted job has shipped.</p>'}`
  }).join('')]
}

function clients(shop) {
  const score = totals(shop)
  const lost = shop.journal.filter(j => j.kind === 'churn' || j.kind === 'lost')
  return ['Client book', `<p>A missed deadline means a 25% discount. The client leaves and their future requests disappear from the schedule.</p>
    ${items([
      ['Shipped by the deadline', score.onTime], ['Shipped late', score.late],
      ['Clients lost', score.lost], ['Repeat offers lost', lost.length - score.lost]
    ])}
    ${lost.length ? lost.map(row => record(shop, row)).join('') : '<p>No clients lost so far.</p>'}`]
}

function guide() {
  const crew = [
    ['booking', 'Checks deadlines and turns down thin margins. Only you can authorize a rush job.'],
    ['stock', 'Watches the next four pulls. Orders paper two shop hours ahead and buys local if the shelf runs dry.'],
    ['press', 'Prints 100 sheets an hour. Earliest deadline wins, then approved rush work. Matching ink breaks a tie.'],
    ['dispatch', 'Ships after one hour of drying and books the sale. Takes over a stalled press reservation after one missed hour.']
  ]
  return ['How it works', `
    <p>Run a five-day letterpress shop. Protect repeat business while earning a profit. Start with <b>Run week</b> or advance one hour at a time.</p>
    <h3>Meet the crew</h3><p>Four independent agents follow fixed rules and share one job book. All orders and dollars are simulated.</p>
    ${crew.map(([actor, text]) => `<div class="crew">${stamp(actor)}<div><b>${roles[actor]}</b><p>${text}</p></div></div>`).join('')}
    <h3>What you control</h3>
    <p>The clock stops for rush orders. Taking one can make another job late. A late client pays 25% less and never returns. Compare both choices at Friday close.</p>
    <p>Try <b>Test outage</b> while work is queued or watch for the first busy hour from Tuesday at 10:00. Dispatch can recover the batch without your help.</p>
    <h3>What each job costs</h3>
    <p>A 100-sheet pull costs $28 in paper and ink. A new ink color costs $12 to set up. Each parcel costs $8 to pack. Booking allows one setup when quoting and requires $25 left over. Delivery fees count separately.</p>
    <h3>Read the shop</h3>
    <p>The proofs show finished designs. We model the final ink pass. The line holds recent proofs. The counter shows paper on hand. Tap the latest print or a figure on the account strip to trace it to its source.</p>
    <p>The shop runs eight production hours a day. Work finished at 16:00 ships next morning, with one final dispatch on Friday at 17:00.</p>
    <p>Pick a day to replay it with your original decisions intact. The week saves in this browser when storage is available and always reopens paused.</p>`]
}

function inbox(shop) {
  const decisions = shop.jobs.filter(job => job.rush && (job.approved != null || job.stage === 'inbox'))
  return ['Your inbox', `<p>${shop.inbox ? 'A rush request needs you on the shop floor.' :
    'Nothing needs your attention. Booking stops the clock when a rush request arrives.'}</p>
    ${decisions.length ? '<h3>Rush history</h3>' + decisions.map(jobButton).join('') : ''}`]
}

export function offer(shop, watching) {
  const { job: id, finish, impact, direct } = shop.inbox
  const job = findJob(shop, id)
  const first = impact[0]
  const risk = first ? findJob(shop, first.id) : null
  let warning = risk ? `<b>${risk.name}</b> would ship ${when(first.after)}, past its ${time(risk.due)} deadline. ` +
    (impact.length === 1 ? 'We’d lose ' + dollars(risk.price - Math.round(risk.price * .75)) + ' and the client.' :
      plural(impact.length - 1, 'other job') + ' would also slip.') :
    'The current queue fits this request without delaying another promise.'
  if (finish > job.due) warning = 'The rush job itself would be late. ' + warning
  return `<div class="request">
    <div class="request-title">${icon('inbox', 24)}<h2>Rush request</h2></div>
    <div class="ticket">${print(job.art)}<div>
      <h3>${job.name}</h3><p>${job.lots * 100} prints by ${time(job.due)}</p>
      <b>${dollars(job.price)}</b> <span>offer</span>
    </div></div>
    <p>About ${dollars(job.price - direct)} left after direct costs if it ships on time.</p>
    <p class="risk">${warning}</p>
    ${watching ? '<p class="read-only">Replaying your original call.</p>' :
      `<div class="decision"><button class="solid" data-do="take">Take rush</button><button class="outline" data-do="pass">Pass</button></div>`}
  </div>`
}

export function closing(shop) {
  const score = totals(shop)
  return `<div class="closing">
    <h2>Friday close</h2>
    <div class="close-total">${dollars(score.profit)}</div><p>operating profit</p>
    ${items([['On time', score.onTime + ' of ' + score.shipped], ['Clients lost', score.lost],
      ['Unfinished orders', score.backlog], ['Outages covered', shop.journal.filter(row => row.kind === 'takeover').length]])}
    <button class="solid" data-do="compare">Compare decisions${icon('arrow', 18)}</button>
    ${openButton('Read the journal', 'journal')}
  </div>`
}

function comparison(shop, actions) {
  const score = totals(shop)
  return ['What if?', `<p>Replay the same week changing only one answer at a time. Each alternative keeps the other call and repeats any outage tests where work is available.</p>
    ${shop.jobs.filter(job => job.approved != null).map(job => {
      const alt = totals(compare(shop.seed, actions, job.id))
      const diff = alt.profit - score.profit
      const scale = Math.max(1, Math.abs(alt.profit), Math.abs(score.profit))
      const bar = (label, amount, current) => `<div class="comparison${current ? ' actual' : ''}">
        <span>${label}</span><div><i style="width:${100 * Math.abs(amount) / scale}%"></i></div><b>${dollars(amount)}</b>
      </div>`
      return `<div class="ticket">${print(job.art)}<div><h3>${job.name}</h3>
        <p>You ${job.approved ? 'took' : 'passed on'} the ${dollars(job.price)} rush.</p></div></div>
        ${bar('Your week', score.profit, true)}
        ${bar(job.approved ? 'If passed' : 'If taken', alt.profit, false)}
        <p>${diff === 0 ? 'Same profit' : dollars(Math.abs(diff)) + (diff > 0 ? ' more' : ' less') + ' profit'}.
        ${score.lost === alt.lost ? 'Same number of clients lost.' : plural(Math.abs(score.lost - alt.lost), alt.lost > score.lost ? 'more client' : 'fewer client') + ' lost.'}</p>`
    }).join('')}`]
}

export function panel(route, shop, actions) {
  const [name, id] = route.split('-')
  switch (name) {
    case 'guide': return guide()
    case 'jobs': return jobs(shop)
    case 'clients': return clients(shop)
    case 'inbox': return inbox(shop)
    case 'event': return story(shop, Number(id))
    case 'job': return jobRecord(shop, Number(id))
    case 'ledger': return ledger(shop)
    case 'compare': return comparison(shop, actions)
    case 'journal':
      return ['Shop journal', `<p>Through ${days[day(shop.at)]} at ${hour(shop.at)}. Select an entry to see the reasoning and any linked job.</p>
        ${[...shop.journal].reverse().map(row => record(shop, row)).join('')}`]
    case 'outages':
      return ['Press outages', `<p>Press reserves each 100-sheet batch before it prints. If the count is missing an hour later, Dispatch claims the same reservation and prints it once.</p>
        ${shop.journal.filter(row => ['test', 'outage', 'takeover', 'restored'].includes(row.kind) ||
          (row.actor === 'dispatch' && row.kind === 'pull')).reverse().map(row => record(shop, row)).join('')}`]
    case 'restart':
      return ['Start a new week?', `<p>This replaces your current week and its replay in this browser. The opening orders stay the same.</p>
        <div class="restart"><button class="solid" data-do="same">Repeat these orders</button>
        <button class="outline" data-do="fresh">Vary the orders</button>
        <button class="quiet" data-do="dismiss">Keep this week</button></div>`]
  }
}

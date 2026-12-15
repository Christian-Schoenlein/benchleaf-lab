import { sign, studio, print } from './art.mjs'
import { canTest, replay, step } from './week.mjs'
import { days, day, dollars, END, hour, time } from './orders.mjs'
import { findJob, totals } from './records.mjs'
import { closing, offer, panel, record } from './panels.mjs'
import { icon } from './marks.mjs'

const $ = id => document.getElementById(id)
const storageKey = 'second-pull.shop.v1'
const dialog = $('detail')
let actions = []
let frames = []
let cursor = null
let playing = false
let delay
let speed = 1
let resumeAfterCall = false
let resumeAfterPanel = false
let trail = []
let canSave = true

function notice(message) {
  $('notice').hidden = !message
  $('notice').textContent = message
}

function save() {
  if (!canSave) return
  try {
    localStorage.setItem(storageKey, JSON.stringify({ seed: live().seed, actions }))
  } catch {
    canSave = false
    notice('Storage is off. This week will last until you reload.')
  }
}

function restore() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) {
      const data = JSON.parse(saved)
      frames = replay(data.seed, data.actions)
      actions = data.actions
      return
    }
  } catch {
    notice('The last week could not be read. A fresh shop is open.')
  }
  frames = replay(1, [])
}

const watching = () => cursor !== null
const live = () => frames.at(-1)
const shown = () => watching() ? frames[cursor] : live()
const forDay = n => frames.flatMap((s, i) => day(s.at) === n ? [i] : [])
const disabled = yes => yes ? 'disabled' : ''
const control = (act, text, glyph, kind = 'quiet', off = false, hint = '') =>
  `<button data-do="${act}" class="${kind}" ${disabled(off)} ${hint ? 'title="' + hint + '" aria-label="' + hint + '"' : ''}>
    ${glyph ? icon(glyph) : ''}${text}</button>`

$('mast').innerHTML = `<h1>${sign()}</h1><p>Four agents run a letterpress shop. <br>You decide which rush jobs to take.</p>
  <div class="tools">${control('guide', 'How it works', 'guide')}${control('restart', 'New week', 'reset')}</div>`

function controls(shop) {
  const d = day(shop.at)
  const isReplay = watching()
  const done = shop.at === END
  const label = playing ? 'Pause' : isReplay ? 'Play day' : done ? 'New week' :
    shop.inbox ? 'Your call' : actions.length === 0 ? 'Run week' : 'Resume'
  const focus = forDay(d)
  const range = isReplay ? `<div class="reel">
    <strong>${icon('replay', 18)} Replay</strong>
    ${control('back', '', 'back', 'quiet', cursor === focus[0], 'Previous moment')}
    <input id="seek" aria-label="Moment in replay" type="range" min="${focus[0]}" max="${focus.at(-1)}" value="${cursor}" ${disabled(focus.length < 2)}>
    ${control('next', '', 'next', 'quiet', cursor === focus.at(-1), 'Next moment')}
    ${control('live', 'Exit replay', 'close')}</div>` : ''
  const dayStrip = days.map((name, i) => {
    const pct = i < d || done ? 100 : i === d ? (shop.at % 8 + 1) * 12.5 : 0
    return `<button data-do="day-${i}" aria-label="Replay ${name}" title="Replay ${name}"
      class="day${i === d ? ' today' : ''}" ${disabled(forDay(i).length < 2)}>${name.slice(0, 3)}
      <span><i style="width:${pct}%"></i></span></button>`
  }).join('')
  return `<div class="bar">
    <div class="clock"><strong>${days[d]}</strong> <time>${hour(shop.at)}</time></div>
    <div class="days">${dayStrip}</div>
    <div class="transport">
      ${isReplay ? '' : control('replay','Replay day','replay', 'quiet replay-button', focus.length < 2)}
      ${isReplay ? '' : control('next', '+1h', 'next', 'outline step-button', done || !!shop.inbox, 'Step one hour')}
      ${control('speed', speed + '×', null, 'outline speed', done && !isReplay, 'Change speed, now ' + speed + '×')}
      ${control('play', label, isReplay || !done ? playing ? 'pause' : (!isReplay && shop.inbox) ? 'inbox' : 'play' : 'reset',
        'solid go', isReplay && focus.length < 2)}
    </div>
  </div>${range}`
}

function workStatus(shop) {
  const incident = shop.incident
  const job = findJob(shop, shop.latest)
  const outage = incident && !incident.back
  const back = incident && incident.back === shop.at
  const target = shop.armed || outage || back ? 'outages' : shop.at === shop.lastPull ? 'job-' + job.id : 'jobs'
  let title = 'Press ready'
  let detail = 'Waiting for the next order'
  if (shop.armed) {
    title = 'Outage scheduled'
    detail = 'The next press reservation will stall'
  } else if (outage && !incident.covered) {
    title = 'Press offline'
    detail = 'Missing count for ' + findJob(shop, incident.job).name
  } else if (outage) {
    title = 'Dispatch took over'
    detail = 'Recovered 100 × ' + job.name
  } else if (back) {
    title = 'Press back online'
    detail = 'Batch checked and counted once'
  } else if (shop.inbox) {
    title = 'Rush job on hold'
    detail = 'Booking needs your decision'
  } else if (shop.at === END) {
    title = 'Shop closed'
    detail = 'Review the week’s orders'
  } else if (shop.at === shop.lastPull) {
    title = job.name
    detail = (job.lots - job.remaining) * 100 + ' of ' + job.lots * 100 +
      ' printed · ' + (job.remaining ? 'On press' : 'Drying')
  }
  const offline = outage && !incident.covered
  const mark = offline || shop.armed ? icon('warn', 33) : outage || back ? icon('check', 32) :
    shop.inbox ? print(findJob(shop, shop.inbox.job).art) : shop.at === shop.lastPull ? print(job.art) : icon('press', 32)
  return `<div class="bench-tools">
    <button class="latest${offline ? ' caution' : ''}" data-do="${target}">
      ${mark}<span><b>${title}</b><small>${detail}</small></span>${icon('arrow', 16)}
    </button>
    ${watching() || (incident && !canTest(shop)) ? control('outages', 'Outage log', 'journal', 'quiet outage', !incident && !shop.armed) :
      control('test', 'Test outage', 'outage', 'outline outage', !canTest(shop), 'Test outage on the next press batch')}
  </div>`
}

function desk(shop) {
  if (shop.inbox) return offer(shop, watching())
  if (shop.at === END && !watching()) return closing(shop)
  const rows = shop.journal.slice(-5).reverse()
  return `<div class="desk-heading">
    <h2><button class="journal-head" data-do="journal">Shop journal${icon('expand', 18)}</button></h2>
    <button class="mail quiet" data-do="inbox">${icon('inbox', 19)} Inbox</button>
    </div>
    <div class="stories">${rows.map(row => record(shop, row)).join('')}</div>
    <button class="full-log quiet" data-do="journal">All ${shop.journal.length} entries ${icon('arrow', 15)}</button>`
}

function accounts(shop) {
  const stats = totals(shop)
  const item = (name, value, route) => `<button data-do="${route}" class="figure">
    <span>${name}${icon('arrow', 13)}</span><b>${value}</b></button>`
  return item('Revenue', dollars(stats.revenue), 'ledger') +
    item('Costs', dollars(stats.costs), 'ledger') + item('Profit', dollars(stats.profit), 'ledger') +
    item('Open jobs', stats.backlog, 'jobs') + item('Shipped', stats.shipped, 'jobs') +
    item('Clients lost', stats.lost, 'clients')
}

function paint() {
  const shop = shown()
  const focused = document.activeElement?.dataset.do
  const seek = document.activeElement?.id === 'seek'
  const slider = $('seek')
  if (slider && watching() && day(frames[Number(slider.min)].at) === day(shop.at)) {
    // Preserve pointer capture while dragging, including across saved decisions.
    const bar = document.createElement('template')
    bar.innerHTML = controls(shop)
    $('controls').querySelector('.bar').replaceWith(bar.content.querySelector('.bar'))
    slider.value = String(cursor)
    slider.previousElementSibling.disabled = cursor === Number(slider.min)
    slider.nextElementSibling.disabled = cursor === Number(slider.max)
  } else $('controls').innerHTML = controls(shop)
  $('scene').style.setProperty('--shot', 1960 / speed + 'ms')
  $('scene').innerHTML = studio(shop, playing) + workStatus(shop)
  $('desk').innerHTML = desk(shop)
  $('accounts').innerHTML = accounts(shop)
  $('footer').innerHTML = `<span>Simulated dollars · Order set ${shop.seed}</span>
    <div>${control('jobs', 'Job book', 'jobs')}${control('ledger', 'Ledger', 'journal')}</div>`
  $('floor').classList.toggle('needs-call', !!shop.inbox)
  if (seek) $('seek')?.focus({ preventScroll: true })
  else if (focused && !dialog.open) document.querySelector('[data-do="' + focused + '"]')?.focus({ preventScroll: true })
  $('announcement').textContent = (watching() ? 'Replay. ' : '') +
    time(shop.at) + '. ' + (shop.inbox ? 'A rush request needs your decision.' : shop.journal.at(-1).title)
}

function move(action) {
  const next = step(live(), action)
  actions.push(action)
  frames.push(next)
  save()
  if (next.inbox) {
    resumeAfterCall = playing
    playing = false
  }
  if (next.at === END) playing = false
}

function tick() {
  if (watching()) {
    const last = forDay(day(shown().at)).at(-1)
    cursor = Math.min(last, cursor + 1)
    if (cursor === last) playing = false
  } else move('hour')
}

function render() {
  clearTimeout(delay)
  paint()
  if (playing && !document.hidden && !dialog.open) {
    const shop = shown()
    const urgent = shop.incident && !shop.incident.back
    const ms = urgent || shop.inbox ? Math.max(1750, 2600 / speed) : 2600 / speed
    delay = setTimeout(() => {
      if (!playing || document.hidden || dialog.open) return
      tick()
      render()
    }, ms)
  }
}

function showPanel(route) {
  if (!dialog.open) {
    resumeAfterPanel = playing
    playing = false
    render()
    trail = []
  } else {
    trail.at(-1).top = dialog.scrollTop
    trail.at(-1).focus = document.activeElement?.dataset.do
  }
  trail.push({ route, top: 0 })
  paintPanel()
}

function paintPanel() {
  const { route, top, focus } = trail.at(-1)
  const [title, body] = panel(route, shown(), actions)
  dialog.innerHTML = `<div class="modal-head">
    ${trail.length > 1 ? control('previous', '', 'left', 'quiet', false, 'Back') : ''}
    <h2 id="modal-heading">${title}</h2>${control('dismiss', '', 'close', 'quiet', false, 'Close')}
    </div><div class="modal-body">${body}</div>`
  if (!dialog.open) dialog.showModal()
  const focused = focus && dialog.querySelector('[data-do="' + focus + '"]')
  const target = focused || dialog.querySelector('.modal-head button')
  target.focus({ preventScroll: true })
  dialog.scrollTop = top
}

function newWeek(fresh) {
  const seed = fresh ? live().seed % 999999 + 1 : live().seed
  resumeAfterPanel = resumeAfterCall = playing = false
  cursor = null
  actions = []
  frames = replay(seed, [])
  speed = 1
  dialog.close()
  save()
  window.scrollTo(0, 0)
}

function handle(action) {
  if (action.startsWith('day-') || action === 'replay') {
    const d = action === 'replay' ? day(shown().at) : Number(action.slice(4))
    cursor = forDay(d)[0]
    playing = forDay(d).length > 1
  } else switch (action) {
    case 'play':
      if (watching()) {
        const points = forDay(day(shown().at))
        if (cursor === points.at(-1)) cursor = points[0]
      } else if (live().at === END) return showPanel('restart')
      else if (live().inbox) {
        $('desk').scrollIntoView({ block: 'nearest' })
        $('desk').querySelector('[data-do="take"]').focus({ preventScroll: true })
        return
      }
      playing = !playing
      break
    case 'next':
      playing = false
      tick()
      break
    case 'back':
      playing = false
      cursor--
      break
    case 'speed':
      speed = speed === 4 ? 1 : speed * 2
      break
    case 'test':
      move('test')
      playing = true
      break
    case 'take':
    case 'pass':
      move(action)
      playing = resumeAfterCall
      resumeAfterCall = false
      break
    case 'live':
      cursor = null
      playing = false
      break
    case 'same':
    case 'fresh':
      newWeek(action === 'fresh')
      break
    case 'dismiss':
      dialog.close()
      return
    case 'previous':
      trail.pop()
      return paintPanel()
    default: return showPanel(action)
  }
  render()
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-do]')
  if (button && !button.disabled) handle(button.dataset.do)
})
document.addEventListener('input', event => {
  if (event.target.id !== 'seek') return
  cursor = Number(event.target.value)
  playing = false
  render()
})
dialog.addEventListener('close', () => {
  playing = resumeAfterPanel && !document.hidden
  resumeAfterPanel = false
  render()
})
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const rect = dialog.getBoundingClientRect()
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
    dialog.close()
  }
})
function suspend() {
  playing = resumeAfterCall = resumeAfterPanel = false
  render()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
})
window.addEventListener('pagehide', suspend)
window.addEventListener('storage', event => {
  if (event.key === storageKey && event.newValue !== JSON.stringify({ seed: live().seed, actions })) {
    suspend()
    canSave = false
    notice('The saved week changed in another tab. This tab has stopped saving. Reload to see the other week.')
  }
})

restore()
render()

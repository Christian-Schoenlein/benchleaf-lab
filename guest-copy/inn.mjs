import { guestCopy, inspect, retrieve, topics } from './memory.mjs'
import { openLedger, temporaryLedger } from './ledger.mjs'
import { desk, panel, unavailable, editor } from './cards.mjs'
import { icon } from './visuals.mjs'

const inn = document.getElementById('inn')
const dialog = document.getElementById('window')
const status = document.getElementById('status')
let ledger
let guest = 'rosa'
let book
let topic = 'room'
let trail = []
let draft
let generation = 0
let saving = false
let opening = false
let connected = false

function clearPanel() {
  trail = []
  draft = null
  dialog.replaceChildren()
}

function dismiss() {
  if (dialog.open) dialog.close()
  clearPanel()
}

function clearView() {
  generation++
  dismiss()
  book = null
  status.textContent = ''
  inn.replaceChildren()
}

function lost() {
  clearView()
  ledger?.close()
  ledger = null
  inn.innerHTML = unavailable(!connected)
}

function render(message = '') {
  const focused = document.activeElement?.dataset.act
  inn.innerHTML = desk(book, topic, message, ledger.temporary)
  const answer = retrieve(book, guest, topic)
  status.textContent = message + ' ' + (answer.assignment ?? 'Reception is waiting for your answer.')
  if (focused) inn.querySelector('[data-act="' + focused + '"]')?.focus({ preventScroll: true })
}

function dataCopy() {
  return JSON.stringify(guestCopy(book, guest), null, 2)
}

function showPanel(route, back = false) {
  if (!back) trail.push(route)
  const [title, content] = panel(route, book, draft)
  dialog.innerHTML = `<header class="modal-head">
    ${trail.length > 1 ? `<button data-act="return" aria-label="Previous">${icon('back')}</button>` : ''}
    <h2 id="modal-title">${title}</h2><button data-act="close" aria-label="Close">${icon('close')}</button>
    </header><div class="modal-content">${content}</div>`
  if (route === 'copy') document.getElementById('preview').textContent = dataCopy()
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
  dialog.querySelector('.modal-head button').focus({ preventScroll: true })
}

function editorFor(route) {
  const [kind, field, slot] = route.split('-')
  const existing = inspect(book).find(f => f.topic === field && f.slot === slot)
  draft = {
    topic: field ?? topic, edit: kind === 'edit', slot: slot === 'usual' ? 'usual' : 'stay',
    value: existing?.value ?? Object.keys(topics[field ?? topic].choices)[0], source: 'guest'
  }
}

function download() {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([dataCopy()], { type: 'application/json' }))
  link.href = url
  link.download = 'guest-copy.json'
  link.click()
  URL.revokeObjectURL(url)
}

// Every visible decision, inspector and download is checked against the selected
// folio. A late read from a previous guest must never repaint the current one.
async function access({ action = null, select = topic, message = '', onReady = null } = {}) {
  if (!ledger || document.hidden || (action && saving)) return
  const id = generation
  const selected = guest
  const expected = book?.revision
  if (action) saving = true
  try {
    const result = await ledger.transact(selected, action, expected)
    if (generation !== id || selected !== guest || document.hidden) return
    const next = result.record
    if (book && next.revision < book.revision) return
    const changed = expected !== undefined && expected !== next.revision
    const conflict = result.stale || (!action && changed)
    const shouldRender = !book || changed || action || select !== topic
    if (conflict || action) dismiss()
    book = next
    if (shouldRender) {
      topic = select
      if (conflict) {
        message = 'The book changed. Please check the latest notes before deciding.'
      }
      render(message)
      if (action && matchMedia('(max-width: 800px)').matches) {
        const letter = inn.querySelector('.letter')
        const bounds = letter.getBoundingClientRect()
        if (bounds.top < 0 || bounds.bottom > innerHeight) letter.scrollIntoView({ block: 'center' })
      }
    }
    if (!conflict) onReady?.()
  } catch {
    if (generation === id) lost()
  } finally {
    if (action) saving = false
  }
}

async function start(temporary = false) {
  if (opening) return
  opening = true
  try {
    ledger = temporary ? temporaryLedger() : await openLedger(update => {
      if (update.guest === guest && update.revision > (book?.revision ?? 0)) {
        dismiss()
        access()
      }
    }, lost)
    connected = true
    await access()
  } catch {
    lost()
  } finally {
    opening = false
  }
}

function changeGuest(id) {
  clearView()
  guest = id
  topic = 'room'
  access()
}

function saveAnswer(field, value, slot) {
  return access({
    action: { kind: 'answer', topic: field, value, slot },
    select: field,
    message: slot === 'usual' ? 'Saved for up to 90 days.' : 'Confirmed for this stay only.'
  })
}

function handle(route) {
  if (route === 'retry') return start()
  if (route === 'temporary') return start(true)
  if (route === 'close') return dismiss()
  if (!book || saving) return
  const [kind, a, b, slot] = route.split('-')
  switch (kind) {
    case 'return':
      return access({ onReady: () => {
        trail.pop()
        draft = null
        if (!trail.length) return dismiss()
        showPanel(trail.at(-1), true)
      } })
    case 'guest': return changeGuest(a)
    case 'topic':
      return access({ select: a, onReady: () => {
        if (matchMedia('(max-width: 800px)').matches) {
          document.querySelector('.letter').scrollIntoView({ block: 'center' })
        }
      } })
    case 'choose':
      return saveAnswer(topic, a, inn.querySelector('input[name="scope"]:checked').value)
    case 'confirm':
      return saveAnswer(topic, retrieve(book, guest, topic).basis.value, 'stay')
    case 'advance':
      return access({ action: { kind: 'return', days: Number(a) }, message: 'Checked out. One-stay notes were cleared.' })
    case 'do':
      return access({ action: { kind: a, topic: b, slot }, select: b || 'room',
        message: { reset: 'Opening example restored.', clear: 'All guest notes forgotten.',
          erase: 'All notes for this preference forgotten.', forget: 'Note forgotten.' }[a] })
    case 'download': return access({ onReady: download })
    default:
      return access({ onReady: () => {
        if (kind === 'add' || kind === 'edit') editorFor(route)
        showPanel(route)
      } })
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-act]')
  if (button) handle(button.dataset.act)
})
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return
  const bounds = dialog.getBoundingClientRect()
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dismiss()
})
dialog.addEventListener('cancel', event => {
  event.preventDefault()
  dismiss()
})
dialog.addEventListener('change', event => {
  if (!draft || event.target.type !== 'radio') return
  const { name, value } = event.target
  if (name === 'topic') draft.value = Object.keys(topics[value].choices)[0]
  draft[name === 'scope' ? 'slot' : name] = value
  const body = dialog.querySelector('.modal-content')
  body.innerHTML = editor(draft)
  body.querySelector('input[name="' + name + '"]:checked')?.focus({ preventScroll: true })
})
dialog.addEventListener('submit', event => {
  event.preventDefault()
  if (!draft || saving) return
  const { topic: field, value, source, slot } = draft
  if (source === 'guest') saveAnswer(field, value, slot)
  else access({ action: { kind: 'hint', topic: field, value }, select: field,
    message: 'Desk report added for this stay only.' })
})

window.addEventListener('focus', () => { if (!document.hidden && ledger && !saving) access() })
window.addEventListener('pagehide', clearView)
window.addEventListener('pageshow', () => { if (!opening && ledger) access() })
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearView()
  else if (ledger) access()
  else if (!opening) start()
})

start()

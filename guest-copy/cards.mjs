import { guests, topics, inspect, retrieve, advances, THRESHOLD, EXPIRY } from './memory.mjs'
import { icon, emblem, date, postage, roomKey, breakfast, bell } from './visuals.mjs'

const when = days => !days ? 'today' : days === 1 ? 'yesterday' : days + ' days ago'
const scope = slot => slot === 'usual' ? 'Saved' : 'This stay only'
const ago = fact => (fact.source === 'guest' ? 'You' : 'Desk note') + ', ' + when(fact.ageDays)
const roomNumber = fact => fact.value === 'sea' ? '7' : '4'
const option = fact => topics[fact.topic].choices[fact.value]
const label = n => n === 1 ? '1 note' : n + ' notes'
const kind = topic => topic === 'room' ? 'view' : 'breakfast'
const greet = guest => 'Dear ' + guests[guest] + ','
const nav = (action, text, glyph, style = 'plain') =>
  `<button data-act="${action}" class="${style}">${glyph ? icon(glyph, 19) : ''}${text}</button>`
const labelRoom = answer => {
  if (answer.assignment) return answer.assignment
  return answer.reason === 'empty' ? 'No request' : 'Waiting for you'
}
const confidence = fact => `<b class="score">${fact.confidence}<small>/100</small></b>`

function card() {
  return `<figure class="postcard">
    <img alt="An Italian hotel and lemon trees above a bay full of sailboats" src="./coast.webp" width="1700" height="1047" fetchpriority="high">
    <figcaption><i>Pensione</i>Limone</figcaption>
  </figure>`
}

function sheet(record, selected) {
  return `<section class="sheet" aria-label="Room sheet">
    <div class="sheet-head"><h2>Room sheet</h2>
      <button class="visit" data-act="later">${date(record.day)} · Visit ${record.visit}${icon('down', 16)}</button>
    </div>
    ${Object.keys(topics).map(topic => {
      const answer = retrieve(record, record.guest, topic)
      const mode = answer.reason === 'confirmed' ? 'Confirmed' : 'Suggested'
      return `<button class="line" data-act="topic-${topic}" aria-pressed="${selected === topic}">
        ${icon(topic, 23)}<span>${topics[topic].title}</span>
        <span class="result${answer.basis ? '' : ' hold'}">${labelRoom(answer)}
          ${answer.basis ? `<small>${mode} · ${answer.basis.confidence}/100</small>` : ''}</span>
        ${icon('right', 16)}</button>`
    }).join('')}
  </section>`
}

const factRow = fact => `<button class="fact" data-act="fact-${fact.topic}-${fact.slot}">
  ${icon(fact.value, 25)}<span class="fact-info"><b>${option(fact)}</b>
    <small>${ago(fact)} · ${scope(fact.slot)}</small></span>
  ${confidence(fact)}${icon('right', 16)}
</button>`

function basis(list, title) {
  if (!list.length) return ''
  return `<div class="basis"><div class="basis-head"><span>${title}</span>
    ${nav('score', 'Confidence ' + icon('guide', 15))}</div>
    ${list.map(factRow).join('')}</div>`
}

const keep = (selected = 'stay') => `<fieldset class="duration">
  <legend class="sr">How long should I keep this?</legend>
  <label><input type="radio" name="scope" value="stay" ${selected === 'stay' ? 'checked' : ''}>This stay only</label>
  <label><input type="radio" name="scope" value="usual" ${selected === 'usual' ? 'checked' : ''}>Future stays too</label>
</fieldset>`

function request(answer) {
  const { topic, reason, considered } = answer
  const room = topic === 'room'
  const question = room ? 'Which view would you like?' : 'Where would you like breakfast?'
  const title = reason === 'empty' ? (room ? 'A room for you?' : 'Time for breakfast?') : 'I might be wrong.'
  const text = {
    conflict: room ? 'My notes disagree about your room. I’ll wait before assigning one.' :
      'My notes disagree about breakfast. I’ll wait before placing an order.',
    unconfirmed: 'I only have a note from the desk. I’d like to hear it from you.',
    empty: 'I have no ' + kind(topic) + ' preference on file. You can choose just for this visit.',
    stale: 'Your last answer is at least 60 days old. I’ll check before using it again.'
  }[reason]
  return `<h2>${title}</h2><p class="message">${text}</p>
    ${reason === 'empty' ? bell : basis(considered, reason === 'conflict' ? 'What I have' : 'On file')}
    <div class="choose">
      <h3>${question}</h3>
      ${keep()}
      <div class="choices">${Object.entries(topics[topic].choices)
        .map(([value, name]) => nav('choose-' + value, name, value, 'solid')).join('')}</div>
    </div>`
}

function offer(answer) {
  const { topic, basis: fact, reason } = answer
  const room = topic === 'room'
  const confirmed = reason === 'confirmed'
  const title = room ? (confirmed ? 'Room ' + roomNumber(fact) + ' is yours.' : 'May I offer room ' + roomNumber(fact) + '?') :
    (confirmed ? 'Breakfast is set.' : 'Your usual breakfast?')
  const description = room ? (fact.value === 'sea' ? 'It looks out to sea.' : 'It opens onto the garden.') :
    (fact.value === 'terrace' ? 'Breakfast on the terrace.' : 'Breakfast brought to your room.')
  const promise = !confirmed ? 'I’ll wait for your approval.' : fact.scope === 'visit' ?
    'This answer expires at checkout.' : 'I’ll remember for up to 90 days.'
  return `<h2>${title}</h2><p class="message">${description} ${promise}</p>
    <div class="souvenir">${room ? roomKey(roomNumber(fact)) : breakfast}</div>
    ${basis([fact], 'What I used')}
    ${answer.masked.length ? '<p class="aside">Your saved answer will apply again after checkout if it’s still current.</p>' : ''}
    <div class="choices resolved">
      ${confirmed ? nav('edit-' + topic + '-' + fact.slot, 'Change answer', 'change', 'solid') :
        nav('confirm', 'Yes, this stay', 'check', 'solid')}
      ${confirmed ? nav('erase-' + topic, 'Forget ' + topic, '', 'outline') :
        nav('edit-' + topic + '-' + fact.slot, 'Change', 'change', 'outline')}
    </div>`
}

export function desk(record, selected, notice, temporary) {
  const { guest } = record
  const answer = retrieve(record, guest, selected)
  const n = inspect(record).length
  return `<header>
    <h1>${emblem}Guest Copy</h1>
    <p>A little inn with a careful memory</p>
    <nav aria-label="Guest">
      ${nav('guests', guests[guest] + icon('down', 16), 'guest')}
      ${nav('notes', 'My notes (' + n + ')', 'notes', 'outline')}
    </nav>
  </header>
  ${temporary ? '<p class="warning">Temporary copy. Changes here disappear on reload and leave the saved book untouched.</p>' : ''}
  <section class="counter" aria-label="Reception">
    <div class="folio paper">${card()}${sheet(record, selected)}</div>
    <article class="letter paper" aria-label="From reception">
      <div class="greeting"><p>${greet(guest)}</p>${postage(record.day)}</div>
      ${answer.basis ? offer(answer) : request(answer)}
    </article>
  </section>
  <footer>
    <div class="operations">${nav('add', 'Add a note', 'plus', 'outline')}${nav('later', 'Next visit', 'calendar', 'outline')}</div>
    <p class="notice">${notice || 'Fictional guests · ' + (temporary ? 'Temporary copy' : 'Saved in this browser')}</p>
    <div class="helpers">${nav('guide','How it works','guide')}${nav('reset', 'Reset guest', 'reset')}</div>
  </footer>`
}

const detailTable = entries => `<dl>${entries.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>`
const cancel = () => nav('return', 'Cancel', '', 'outline')
const confirmBtns = (text, action) => `<div class="choices">${nav(action, text, '', 'solid danger')}${cancel()}</div>`

function detail(record, topic, slot) {
  const answer = retrieve(record, record.guest, topic)
  const fact = inspect(record).find(f => f.topic === topic && f.slot === slot)
  const use = answer.masked.some(f => f.slot === slot) ? 'Set aside for this stay' :
    answer.basis?.slot === slot ? 'Used for the room sheet' :
    answer.reason === 'conflict' ? 'Blocked by disagreement' :
    answer.reason === 'stale' ? 'Too old to use' : answer.basis ? 'Agrees with your answer' : 'Needs confirmation'
  return `<div class="note-title">${icon(fact.value, 31)}<h3>${option(fact)}</h3></div>
    ${detailTable([
      ['Guest', guests[record.guest]], ['Applies to', topics[topic].title],
      ['Source', slot === 'hint' ? 'Desk report' : 'Guest confirmation'],
      ['Received', when(fact.ageDays) + ' · Visit ' + fact.issuedOnVisit],
      ['Scope', slot === 'usual' ? 'This guest across stays' : 'This stay only'],
      ['Forget', slot === 'usual' ? 'In ' + fact.expiresInDays + (fact.expiresInDays === 1 ? ' day' : ' days') : 'At checkout'],
      ['Confidence', fact.confidence + ' / 100'], ['Decision', use]
    ])}
    ${nav('score', 'How confidence works', 'guide')}
    <div class="choices">${nav('edit-' + topic + '-' + slot, 'Correct', 'change', 'solid')}
      ${nav('forget-' + topic + '-' + slot, 'Forget note', '', 'outline')}</div>`
}

function notebook(record) {
  const facts = inspect(record)
  return `<p>${facts.length ? label(facts.length) + ' for ' + guests[record.guest] + '. Open one to correct it or see why it matters.' :
    'The guest book has no preferences for ' + guests[record.guest] + '. Add a note whenever you’re ready.'}</p>
    ${Object.keys(topics).map(topic => {
      const saved = facts.filter(f => f.topic === topic)
      return `<div class="subject"><h3>${topics[topic].title}</h3>
        ${saved.length ? saved.map(factRow).join('') : '<p>No notes on file.</p>'}</div>`
    }).join('')}
    <div class="choices">${nav('add', 'Add a note', 'plus', 'solid')}${nav('copy', 'Data copy', 'download', 'outline')}</div>
    ${facts.length ? nav('clear', 'Forget all my notes', '', 'plain destructive') : ''}`
}

function radio(name, value, nameText, checked) {
  return `<label><input name="${name}" type="radio" value="${value}" ${checked ? 'checked' : ''}>${nameText}</label>`
}

function choices(draft) {
  return Object.entries(topics[draft.topic].choices)
    .map(([value, label]) => radio('value', value, label, value === draft.value)).join('')
}

export function editor(draft) {
  return `<form id="note-form">
    <fieldset class="fields"><legend>About</legend>
      ${draft.edit ? '<b>' + topics[draft.topic].title + '</b>' :
        Object.keys(topics).map(topic => radio('topic', topic, topics[topic].title, topic === draft.topic)).join('')}
    </fieldset>
    <fieldset class="fields"><legend>Preference</legend>${choices(draft)}</fieldset>
    ${draft.edit ? '' : `<fieldset class="fields"><legend>Who said it?</legend>
      ${radio('source', 'guest', 'I confirm it', draft.source === 'guest')}
      ${radio('source', 'desk', 'Desk report', draft.source === 'desk')}</fieldset>`}
    ${draft.source === 'guest' ? `<h3>Keep it for</h3>${keep(draft.slot)}` : ''}
    <p class="hint">${draft.source === 'desk' ? 'A desk report scores 46/100 and lasts one stay. It can prompt a question but cannot settle one.' :
      draft.slot === 'usual' ? 'This replaces all ' + draft.topic + ' notes for this guest. It expires after 90 days.' :
      'Your answer replaces any current ' + draft.topic + ' report. Saved preferences stay on file.'}</p>
    <button class="solid stretch" type="submit">${draft.edit ? 'Save correction' : 'Add note'}</button>
  </form>`
}

function guide() {
  return `<p>Play the guest at a fictional seaside inn. The clerk follows rules, with no language model or real booking service.</p>
    <h3>Try a one-night exception</h3>
    <p>Pick a view for this stay. Open <b>Next visit</b> to see what survives checkout. If your saved choice is still current, the clerk can offer it again.</p>
    <h3>Make the clerk hesitate</h3>
    <p>Use <b>Add a note</b> to report the opposite view from the desk. A disagreement stops the assignment, even when one note scores higher.</p>
    <h3>Control your record</h3>
    <p>Open <b>My notes</b> to inspect or remove individual facts. You can also forget the whole guest’s record of preferences. Reset guest deliberately restores the fictional opening notes.</p>
    <p>Checking this guest’s book on a new UTC day counts as checkout. The clerk checks again when you return to the tab or use the desk. Both guests are available to anyone using this browser.</p>
    ${nav('score', 'How confidence works', 'guide')}`
}

const scoring = `<p>The score describes how much weight the clerk gives a note. These points come from fixed rules.</p>
  ${detailTable([['You, this stay', '100 / 100'], ['You, saved', '99 / 100 initially'], ['Desk report', '46 / 100'], ['Minimum to offer', THRESHOLD + ' / 100']])}
  <p>Saved answers lose one point every two days. At day 60 the clerk asks again. At day ${EXPIRY} the note is removed.</p>
  <p>Your one-stay answer sets aside a saved choice until checkout. A conflicting new report stops the clerk even if you just answered. Repeating a report never raises its score.</p>`

export function panel(route, record, draft) {
  const [name, topic, slot] = route.split('-')
  const guest = guests[record.guest]
  switch (name) {
    case 'guide': return ['How it works', guide()]
    case 'score': return ['Confidence', scoring]
    case 'guests': return ['Change guest', `<p>Two fictional guests share this device. Each has a separate record and visit clock.</p>
      ${Object.entries(guests).map(([id, who]) => `<button data-act="guest-${id}" class="select-row">
        ${icon('guest')}${who}${id === record.guest ? '<small>Current guest</small>' : icon('right', 16)}</button>`).join('')}`]
    case 'notes': return [guest + '’s notes', notebook(record)]
    case 'fact': return ['Note details', detail(record, topic, slot)]
    case 'later': return ['Next visit', `<p>Check out and return as ${guest}. This clears one-stay notes. Saved preferences need a check at day 60 and disappear at day 90.</p>
      ${advances.map(days => `<button data-act="advance-${days}" class="select-row">
        ${icon('calendar')}${days === 1 ? 'Tomorrow' : 'In ' + days + ' days'}
        <small>${date(record.day + days)}</small>${icon('right', 16)}</button>`).join('')}`]
    case 'add': case 'edit': return [draft.edit ? 'Correct a preference' : 'A note for reception', editor(draft)]
    case 'clear': return ['Forget all notes?', `<p>Erase every preference for ${guest} from this copy. The other guest’s notes stay intact. Earlier downloads cannot be recalled.</p>${confirmBtns('Forget all', 'do-clear')}`]
    case 'forget': return ['Forget this note?', `<p>Remove just this ${topic} note for ${guest}. Other notes may guide the next offer. Any earlier downloads stay unchanged.</p>${confirmBtns('Forget note', 'do-forget-' + topic + '-' + slot)}`]
    case 'erase': return ['Forget ' + topic + '?', `<p>Remove all ${topic} preferences for ${guest}, including saved answers and desk reports. Earlier downloads stay unchanged.</p>${confirmBtns('Forget ' + topic, 'do-erase-' + topic)}`]
    case 'reset': return ['Reset ' + guest + '?', `<p>Replace this guest’s notes with the opening example, including any fictional preferences you previously removed. This starts the visit clock over.</p>${confirmBtns('Reset guest', 'do-reset')}`]
    case 'copy': return ['Data copy', `<p>Only ${guest}’s current notes are included. Forgetting a note removes it from future copies. It cannot erase a file you already downloaded.</p>
      <pre id="preview"></pre>${nav('download', 'Download JSON', 'download', 'solid stretch')}`]
  }
}

export function unavailable(initial) {
  return `<div class="blocked paper"><h2>The book is closed.</h2>
    <p>${initial ? 'I can’t open the saved guest book in this browser.' :
    'I couldn’t verify the latest record. I’ve hidden the room offer until I can read it again.'}</p>
    ${nav('retry', 'Try again', 'reset', 'solid')}
    ${initial ? `<p>You can try a temporary copy. It starts with fictional examples and disappears on reload. It leaves any saved book untouched.</p>
      ${nav('temporary', 'Use a temporary copy', '', 'outline')}` : ''}</div>`
}

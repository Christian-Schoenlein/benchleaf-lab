import { readWav, writeWav, render, maxBytes } from './audio.js'
import { analyze, plan, splice } from './infer.js'
import { draw, overview, maximum } from './drawing.js'

const $ = id => document.getElementById(id)
const sourcePage = 'https://oceanexplorer.noaa.gov/news/golden-orb/'
const credit = 'NOAA Ocean Exploration, Seascape Alaska'
const wave = $('wave')
const sheet = $('sheet')
// Only display fragments on the bundled excerpt. They never enter analyze() or plan().
const fragments = [
  [.26, 1.63, 'Let’s give it a little tickle.'],
  [3.75, 5.59, 'Oh … soft.'],
  [6.68, 8.32, 'Soft dermal layer. Okay.'],
  [9.84, 11.46, 'Hmm. Yeah.'],
  [13.32, 16.08, 'It seems like it …']
]
let session, shown, playing, ctx, noticeTimer, generation = 0
const pretty = n => Number(n.toFixed(2)).toString()
const sec = samples => samples > 0 && samples / session.source.rate < .005 ? 'under 0.01 s' : pretty(samples / session.source.rate) + ' s'
const exact = samples => (samples / session.source.rate).toFixed(2) + ' s'
const choice = () => session.decisions.at(-1)
const setVisible = (id, yes) => { $(id).hidden = !yes }

function notice(message) {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  setVisible('notice', true)
  noticeTimer = setTimeout(() => setVisible('notice', false), 4400)
}

function nextDecision() {
  drag = null
  const {source, report, decisions, target} = session
  const p = plan(report, target, decisions)
  const cuts = decisions.filter(d => d.remove).sort((a,b) => a.at - b.at)
  const mix = render(source, cuts)
  const map = index => cuts.reduce((pos,e) => pos - Math.max(0, Math.min(index-e.at,e.remove)), index)
  const seams = cuts.map(e => map(e.at))
  let start = 0, end = mix.length, words
  if (p.next) {
    const {gap} = p.next
    const a = gap.from / source.rate, b = gap.to / source.rate
    if (session.sample) {
      const left = fragments.filter(f => f[1] <= a + .04).at(-1)
      const right = fragments.find(f => f[0] >= b - .04)
      if (left && right && a - left[1] < 1.3 && right[0] - b < 1.3) words = [left,right]
    }
    const a0 = words ? words[0][0] - .27 : a - 1.95
    const b0 = words ? words[1][1] + .24 : b + 1.95
    start = map(Math.max(0, Math.round(a0 * source.rate)))
    end = map(Math.min(source.length, Math.round(b0 * source.rate)))
  }
  shown = { ...p, cuts, mix, map, seams, words, start, end, clip: render(mix, [], start, end) }
  setDraft(session.draft)
  const pending = !!p.next
  $('desk').classList.toggle('final', !pending)
  $('undo').disabled = !session.history.length
  $('target').textContent = sec(target)
  $('duration').textContent = exact(mix.length)
  $('name').textContent = session.name
  $('name').title = session.name
  $('before').querySelector('span').textContent = pending ? 'Before' : 'Original'
  $('after').querySelector('span').textContent = pending ? 'With cut' : cuts.length ? 'Play edit' : 'Play tape'
  $('full').querySelector('span').textContent = cuts.length ? 'Full edit' : 'Full tape'
  for (const id of ['hold','apply','adjustCut','why']) setVisible(id, pending)
  setVisible('before', pending || cuts.length)
  setVisible('download', !pending)
  setVisible('overview', pending)
  if (pending) $('overview').append($('undo'))
  else $('download').before($('undo'))
  setVisible('undo', pending || !!session.history.length)
  setVisible('full', pending)
  $('adjustCut').setAttribute('aria-expanded', 'false')
  setVisible('tuning', false)
  setVisible('desk', true)
  setVisible('loading', false)
  $('slot').disabled = false
  $('credit').replaceChildren()
  if (session.sample) {
    const link = document.createElement('a')
    link.href = sourcePage
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    link.textContent = credit
    $('credit').append('Audio courtesy of ', link)
  } else {
    $('credit').textContent = 'Your recording stays on this device.'
  }
  updateText()
  paint()
  $('speak').textContent = $('question').textContent + ' ' + $('reason').textContent
}

function setDraft(draft) {
  const {next, map, start, clip} = shown
  if (!next) return
  const {rate} = session.source
  const cut = splice(next.gap, draft?.remove ?? next.remove, rate)
  if (draft?.at != null) {
    const guard = Math.round(.10 * rate)
    cut.at = Math.max(next.gap.from + guard, Math.min(draft.at, next.gap.to - cut.remove - cut.fade - guard))
  }
  shown.cut = cut
  shown.local = { ...cut, at: map(cut.at) - start }
  shown.audition = render(clip, [shown.local])
  $('amount').max = Math.round(next.gap.max * 100 / rate)
  $('amount').value = Math.max(1, Math.round(cut.remove * 100 / rate))
  $('trim').textContent = exact(cut.remove)
  $('amount').setAttribute('aria-valuetext', exact(cut.remove))
  $('restore').disabled = cut.remove === next.remove && cut.at === next.at
}

function headline(prefix, emphasis, suffix) {
  $('question').replaceChildren(prefix)
  if (emphasis) {
    const strong = document.createElement('strong')
    strong.textContent = emphasis
    strong.insertAdjacentHTML('beforeend', '<svg aria-hidden="true" viewBox="0 0 170 9" preserveAspectRatio="none"><path fill="currentColor" d="M1 6Q52 -2 163 2L169 4 165 5Q73 3 6 9Z"/></svg>')
    $('question').append(strong)
  }
  $('question').append(suffix)
}

function updateText() {
  const {next, cut, need, current, cuts, capacity} = shown
  const {target, decisions} = session
  let reason
  if (!next) {
    if (need) {
      headline('Still ', sec(need), ' over.')
      reason = 'No clear pauses left. Try a longer slot or undo a choice.'
      if (!decisions.length) reason = 'No clear pauses to trim. Try a longer slot.'
    } else {
      if (current === target) headline('', pretty(target / session.source.rate) + (target === session.source.rate ? ' second' : ' seconds'), ' on the dot.')
      else headline('Fits in ', sec(target), '.')
      const detail = cuts.length === 1 ? 'One pause shortened.' : cuts.length ? cuts.length + ' pauses shortened.' : 'No cuts needed.'
      reason = detail + ' Your original stays intact.'
    }
    wave.setAttribute('aria-label', 'Full tape, ' + exact(current) + ', with ' + cuts.length + ' cuts.')
    $('reason').textContent = reason
    return
  }
  headline('Cut ', sec(cut.remove), ' from this pause?')
  const over = need - cut.remove
  const kept = sec(next.gap.length - cut.remove)
  const lastHeld = choice()?.remove === 0
  if (!over) reason = 'Leave ' + kept + ' here and fit the ' + sec(target) + ' slot.'
  else if (over < 0) reason = 'Leave ' + kept + ' here and finish ' + sec(-over) + ' under the slot.'
  else if (capacity - next.gap.max < over) reason = 'Even with the other pauses trimmed, you’d be ' + sec(over - capacity + next.gap.max) + ' over.'
  else reason = (lastHeld ? 'Previous pause kept.' : 'Keep ' + kept + ' here.') + ' This cut would leave ' + sec(over) + ' to find.'
  if (shown.words?.[0] === fragments[0] && !over) reason = 'Leave ' + kept + ' for the reply and land at ' + sec(target) + '.'
  $('reason').textContent = reason
  wave.setAttribute('aria-label', 'A ' + exact(next.gap.length) + ' pause. Remove ' + exact(cut.remove) + ' at ' + exact(cut.at) + '.')
}

function paint() {
  if (!shown) return
  const {next, clip, local, start, end, mix, seams, words, cut, audition} = shown
  const {source, peak} = session
  const mode = playing?.button
  const wide = mode === 'full' || !next
  const joined = mode === 'after' && next
  const original = mode === 'before' && !next
  const audio = original ? source : wide ? mix : joined ? audition : clip
  const offset = wide ? 0 : start
  const highlight = !next || joined ? null : wide ? {...local, at: local.at+start} : local
  const marks = original ? [] : seams.filter(x => x >= offset && x < (wide ? mix.length : end))
    .map(x => x-offset - (joined && x-offset > local.at ? local.remove : 0))
  if (joined) marks.push(local.at)
  draw(wave, audio, peak, offset, highlight, marks)
  overview($('track'), original ? source : mix, peak, next ? start : 0, next ? end : 0, local, null, original ? [] : seams)
  $('elapsed').textContent = exact(original ? source.length : mix.length)
  const note = $('spliceNote')
  const wordsVisible = next && !wide
  const position = wordsVisible ? (joined ? local.at / audition.length : (local.at + local.remove/2) / clip.length) : .5
  const mobile = wave.clientWidth < 650
  const balance = !mobile && wordsVisible && position > .33 && position < .67 ? position : .5
  $('quotes').style.gridTemplateColumns = balance + 'fr ' + (1-balance) + 'fr'
  $('quotes').classList.toggle('generic', !words)
  for (const [i,id] of ['beforeWords','afterWords'].entries()) {
    setVisible(id, wordsVisible)
    $(id).textContent = words ? '“' + words[i][2] + '”' : ''
  }
  note.style.left = (balance * 100) + '%'
  if (wide) note.textContent = original ? 'Original recording  ·  ' + exact(source.length)
    : (mode === 'after' ? 'Playing  ·  ' : 'Full tape  ·  ') + exact(mix.length)
  else if (joined) note.textContent = 'Splice'
  else note.textContent = '−' + sec(cut.remove)
}

function record(change) {
  halt()
  const {decisions, target, draft} = session
  session.history.push({decisions, target, draft})
  Object.assign(session, {draft: null}, change)
  nextDecision()
}

function decide(accept) {
  const {cut, next} = shown
  const edit = { ...cut, remove: accept ? cut.remove : 0, offered: next.remove }
  record({decisions: [...session.decisions, edit]})
}

function undo() {
  if (!session?.history.length) return
  halt()
  Object.assign(session, session.history.pop())
  nextDecision()
}

function modal(body, title) {
  halt()
  for (const id of ['whyBody','proof','timeForm','openBody']) setVisible(id, body === id)
  sheet.classList.toggle('wide', body === 'proof')
  $('sheetTitle').textContent = title
  sheet.showModal()
}

function explain() {
  const {next, cut, need, capacity, count} = shown
  const {gap} = next
  const held = session.decisions.filter(d => !d.remove).length
  const sections = [
    'This ' + sec(gap.length) + ' stretch sits about ' + Math.round(gap.margin) + ' dB below the sounds on either side. The splice leaves ' + sec(gap.length - cut.remove) + ' of the pause.',
    'The cut starts ' + sec(cut.at) + ' into the original. A 12 ms crossfade smooths the join.'
  ]
  if (cut.remove !== next.remove) sections.push('You changed the suggested cut from ' + sec(next.remove) + ' to ' + sec(cut.remove) + '.')
  else if (need > capacity) sections.push('The remaining pauses can give back at most ' + sec(capacity) + '.')
  else if (count > 1) sections.push('It takes ' + count + ' more cuts to fit the slot. This one saves the most time for its risk.')
  else sections.push('One cut fits the slot, so the other pauses can stay.')
  if (held) sections.push('Pauses you keep are protected. That choice also makes similar pauses less attractive for this edit.')
  sections.push('Soft speech can look like room tone. Listen before you cut.')
  $('whyBody').replaceChildren(...sections.map(t => {
    const p = document.createElement('p')
    p.textContent = t
    return p
  }))
  modal('whyBody', 'Why this pause?')
}

function halt() {
  if (!playing) return
  const state = playing
  playing = null
  cancelAnimationFrame(state.frame)
  state.node.onended = null
  if (state.started) state.node.stop()
  state.node.disconnect()
  const btn = $(state.button)
  btn.classList.remove('playing')
  btn.querySelector('use').setAttribute('href','#play')
  btn.setAttribute('aria-pressed','false')
  setVisible('needle',false)
  paint()
}

async function audition(button) {
  if (!shown) return
  const active = playing?.button
  halt()
  if (active === button) return
  const {source} = session
  const {next, mix, clip, audition: edited} = shown
  const audio = button === 'full' ? mix : button === 'after' ? edited || mix : next ? clip : source
  try {
    ctx ??= new AudioContext()
    const waking = ctx.resume()
    const buffer = ctx.createBuffer(audio.channels.length, audio.length, audio.rate)
    audio.channels.forEach((v,i) => buffer.copyToChannel(v,i))
    const node = ctx.createBufferSource()
    node.buffer = buffer
    node.connect(ctx.destination)
    const current = playing = {node, button}
    const fold = next && button === 'after' && clip.length < 8 * clip.rate
      && !matchMedia('(prefers-reduced-motion: reduce)').matches
    let folded = !fold
    const btn = $(button)
    btn.classList.add('playing')
    btn.setAttribute('aria-pressed','true')
    btn.querySelector('use').setAttribute('href','#stop')
    paint()
    await waking
    if (playing !== current) return
    const t0 = ctx.currentTime
    node.onended = () => { if (playing === current) halt() }
    node.start(t0)
    current.started = true
    setVisible('needle',true)
    function progress() {
      if (playing !== current) return
      const t = Math.min(buffer.duration, Math.max(0, ctx.currentTime - t0))
      let span = buffer.duration
      if (!folded) {
        if (t >= .24) { folded = true; paint() }
        else {
          // Collapse only the proposed interval while playback starts.
          // Sound always comes from the same complete render as export.
          const {local, start, seams, end} = shown
          const remove = Math.round(local.remove * (1 - (1 - t / .24) ** 3))
          const visual = render(clip, [{...local, remove}])
          const lines = seams.filter(x => x >= start && x < end)
            .map(x => x-start - (x-start > local.at ? remove : 0))
          draw(wave, visual, session.peak, start, {...local, remove: local.remove-remove}, lines)
          span = visual.length / visual.rate
        }
      }
      $('needle').style.left = (100 * t / span) + '%'
      if (!next || button === 'full') $('elapsed').textContent = t.toFixed(2) + ' s'
      current.frame = requestAnimationFrame(progress)
    }
    progress()
  } catch {
    halt()
    notice('Playback is unavailable. Check your audio output and try again.')
  }
}

async function load(file) {
  const token = ++generation
  halt()
  try {
    if (file && file.size > maxBytes) throw new Error('Choose a WAV under 48 MB.')
    let bytes
    if (file) bytes = await file.arrayBuffer()
    else {
      const response = await fetch('./sample/tickle.wav')
      if (!response.ok) throw new Error('Sample unavailable. Open your own WAV to begin.')
      bytes = await response.arrayBuffer()
    }
    if (generation !== token) return
    const source = readWav(bytes)
    const report = analyze(source)
    const {rate, length} = source
    const seconds = length / rate
    const reserve = report.gaps.reduce((sum,g) => sum + g.max, 0) / rate
    const goal = file ? Math.max(.5, Math.floor((seconds - Math.min(seconds * .08, reserve * .6)) * 10) / 10) : 15
    halt()
    session = {source, report, peak: maximum(source), decisions: [], history: [], sample: !file,
      target: Math.round(rate * goal), name: file ? file.name : 'The golden orb'}
    setVisible('notice', false)
    nextDecision()
  } catch (error) {
    if (generation !== token) return
    if (!session) $('loading').textContent = 'Open a WAV to begin.'
    notice(error.message || 'Choose a different WAV.')
  }
}

function download() {
  halt()
  const memo = session.sample ? credit + '. ' + sourcePage + ' Field excerpt, filtered' +
    (shown.cuts.length ? ' and edited for time.' : '.') + ' No endorsement.' : ''
  const wav = writeWav(shown.mix, memo)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([wav], {type:'audio/wav'}))
  a.download = (session.sample ? 'golden-orb' : session.name.replace(/\.wav$/i, '')) + '-cut.wav'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}

let drag
function nearestEdge(event) {
  if (!shown?.next || playing) return null
  const {local, clip} = shown
  const bounds = wave.getBoundingClientRect()
  const x = event.clientX - bounds.left
  const left = local.at / clip.length * bounds.width
  const right = (local.at + local.remove) / clip.length * bounds.width
  if (Math.min(Math.abs(x - left), Math.abs(x - right)) > 22) return null
  return Math.abs(x - left) < Math.abs(x - right) ? -1 : 1
}
wave.onpointerdown = e => {
  const edge = nearestEdge(e)
  if (!edge || e.button !== 0 || drag) return
  wave.setPointerCapture(e.pointerId)
  drag = {edge, id: e.pointerId, x: e.clientX, cut: shown.cut}
}
wave.onpointermove = e => {
  wave.style.cursor = drag || nearestEdge(e) ? 'ew-resize' : ''
  if (drag?.id !== e.pointerId) return
  const {edge, cut, x} = drag
  const rate = session.source.rate
  const change = edge * (e.clientX - x) / wave.clientWidth * shown.clip.length
  const cents = Math.max(1, Math.round((cut.remove + change) * 100 / rate))
  const remove = Math.min(shown.next.gap.max, Math.round(cents * rate / 100))
  session.draft = {remove, at: edge === 1 ? cut.at : cut.at + cut.remove - remove}
  setDraft(session.draft)
  updateText()
  paint()
}
wave.onlostpointercapture = () => { drag = null }
$('amount').oninput = () => {
  halt()
  session.draft = {remove: Math.round($('amount').valueAsNumber * session.source.rate / 100)}
  setDraft(session.draft)
  updateText()
  paint()
}
$('restore').onclick = () => {
  halt()
  session.draft = null
  setDraft(null)
  updateText()
  paint()
}
$('adjustCut').onclick = () => {
  const show = $('tuning').hidden
  setVisible('tuning', show)
  $('adjustCut').setAttribute('aria-expanded', String(show))
  if (show) $('amount').focus()
}
$('openFile').onclick = () => modal('openBody','Open a recording')
$('local').onclick = () => $('choose').click()
$('choose').onchange = e => {
  const file = e.target.files[0]
  e.target.value = ''
  if (file) { sheet.close(); load(file) }
}
$('demo').onclick = () => { sheet.close(); load() }
$('slot').onclick = () => {
  $('time').value = pretty(session.target / session.source.rate)
  modal('timeForm','Air slot')
  $('time').focus()
  $('time').select()
}
$('timeForm').onsubmit = e => {
  e.preventDefault()
  const target = Math.round($('time').valueAsNumber * session.source.rate)
  sheet.close()
  if (target !== session.target) record({target})
}
$('why').onclick = explain
$('dismiss').onclick = () => sheet.close()
$('compare').onclick = () => {
  for (const img of $('proof').querySelectorAll('img')) img.src = img.dataset.src
  modal('proof','What this replaces')
}
$('apply').onclick = () => decide(true)
$('hold').onclick = () => decide(false)
$('undo').onclick = undo
$('download').onclick = download
for (const id of ['before','after','full']) {
  $(id).onclick = () => audition(id)
  $(id).setAttribute('aria-pressed', 'false')
}
document.addEventListener('keydown', e => {
  if (sheet.open || !shown || e.target instanceof HTMLInputElement || e.repeat) return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault()
    undo()
  } else if (e.key === 'Escape') halt()
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    playing ? halt() : audition('after')
  }
})
window.addEventListener('dragover', e => {
  if (!e.dataTransfer.types.includes('Files')) return
  e.preventDefault()
  if (!sheet.open) setVisible('drop',true)
})
window.addEventListener('dragleave', e => { if (!e.relatedTarget) setVisible('drop',false) })
window.addEventListener('drop', e => {
  e.preventDefault()
  setVisible('drop',false)
  const file = e.dataTransfer.files[0]
  if (!file) return
  if (sheet.open) sheet.close()
  load(file)
})
window.addEventListener('pagehide', halt)
document.addEventListener('visibilitychange', () => { if (document.hidden) halt() })
new ResizeObserver(paint).observe(wave)
document.fonts.ready.then(paint)
load()

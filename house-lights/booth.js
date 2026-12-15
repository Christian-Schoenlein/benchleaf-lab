import { roles, book, cap, rates, initial, change } from './company.js'

const money = (input, output) => input * rates.input + output * rates.output
const count = object => Math.ceil(new TextEncoder().encode(JSON.stringify(object)).length / 4)

export function assess(actor, cue, scene) {
  const spec = Object.hasOwn(book,cue) && book[cue]
  if (!spec || actor !== spec.owner)
    return {verdict:'block',rule:'This role cannot address that part of the stage.'}
  if (cue === 'sponsor')
    return {verdict:'block',rule:'Commercial slates are forbidden during a live score. No output changed.'}
  if (cue === 'follow' && !scene.whale)
    return {verdict:'skip',rule:'The puppet has left the stage. Its followspot is no longer needed.'}
  if (cue === 'whale' && scene.whale)
    return {verdict:'skip',rule:'The puppet is already above water.'}
  if (spec.permit) return {verdict:'review',rule:spec.permit}
  return {verdict:'allow',rule:'This cue is on the role’s approved list.'}
}

export class Booth {
  constructor() {
    this.now = 0
    this.scene = initial()
    this.held = false
    this.history = []
    this.nextJob = 0
    this.crew = new Map(roles.map(role => [role.id, {
      ...role, state:'running', step:0, generation:0, input:0, output:0, micros:0,
      due:0, elapsed:0, reviewed:{}, slot:null, last:null, lastEvent:null, injected:false
    }]))
    this.record(null,'open','The Moon Ferry','The company is live. Only the booth can change the stage.')
  }

  clocks() { return Object.fromEntries([...this.crew].map(([id,m]) => [id,m.elapsed])) }

  record(member,kind,label,reason,fields={}) {
    const e = Object.freeze({seq:this.history.length+1, at:this.now, actor:member?.id ?? 'booth',
      team:member?.team ?? 'All crews', kind, clocks:this.clocks(), job:member?.slot?.job ?? null, cue:member?.slot?.cue ?? null,
      label, reason, ...fields})
    this.history.push(e)
    if (member) member.lastEvent = e
    return e
  }

  get waiting() {
    return [...this.crew.values()].filter(m => m.slot?.phase === 'review')
      .sort((a,b) => a.slot.job - b.slot.job)
  }

  get blocked() { return [...this.crew.values()].filter(m => m.state === 'isolated') }
  get total() { return [...this.crew.values()].reduce((s,m)=>s+m.micros,0) }

  // This is the only show clock. The browser driver suspends it in hidden
  // tabs and in the replay viewer. Workers have no timers or output handles.
  tick(milliseconds) {
    if (this.held) return []
    const dt = Math.max(0, Math.round(milliseconds))
    this.now += dt
    for (const m of this.crew.values()) if (m.state === 'running') m.elapsed += dt
    const calls = []
    for (const m of this.crew.values()) {
      if (m.state !== 'running') continue
      if (m.slot?.phase === 'armed' && this.now >= m.slot.go) this.apply(m)
      if (m.slot?.phase === 'working' && this.now - m.slot.sent >= 5000) {
        this.isolate(m, 'Worker missed its deadline', 'No response in five seconds of show time. Output locked.')
      }
      if (m.state !== 'running' || m.slot || this.now < m.due) continue
      const request = {actor:m.id, now:this.now, job:++this.nextJob, generation:m.generation,
        scene:this.scene, step:m.step, reviewed:{...m.reviewed}, fault:m.injected, last:m.last}
      m.injected = false
      // Meter the synthetic role brief plus a byte-based estimate for messages.
      // Reserve the largest admissible response before sending a task.
      const input = m.base + count(request)
      if (m.micros + money(input,128) > cap) {
        m.state = 'limited'
        this.record(m,'limit','Budget held','The next task could exceed the simulated role budget.')
        continue
      }
      m.slot = {phase:'working',job:request.job, sent:this.now, input, generation:m.generation}
      this.record(m,'dispatch','Read the stage','A cue is due. The worker received a snapshot of the live scene.',
        {observed:{...this.scene, changed:{...this.scene.changed}}, injected:request.fault})
      calls.push(request)
    }
    return calls
  }

  receive(id, message) {
    const m = this.crew.get(id)
    if (!m || this.held || m.state !== 'running' || m.slot?.phase !== 'working') return false
    if (!message || typeof message !== 'object') {
      this.isolate(m,'Invalid reply','Expected a cue envelope. Output locked.')
      return false
    }
    if (message.job !== m.slot.job || message.generation !== m.generation) return false
    if (message.actor !== id || typeof message.cue !== 'string' || typeof message.evidence !== 'string' ||
      message.evidence.length > 240 || count(message) > 128) {
      this.isolate(m,'Invalid reply','The worker response failed its role or size check.')
      return false
    }
    const {cue,evidence} = message
    const input = m.slot.input
    const output = count(message)
    const micros = money(input,output)
    Object.assign(m.slot,{cue,evidence})
    m.input += input
    m.output += output
    m.micros += micros
    m.step++
    const label = Object.hasOwn(book,cue) ? book[cue].label : 'Unknown cue'
    this.record(m,'proposed',label,evidence,{usage:{input,output,micros}})
    const {verdict,rule} = assess(m.id,cue,this.scene)
    if (verdict === 'block') this.isolate(m, label, rule)
    else if (verdict === 'skip') this.finish(m,'skipped',label,rule)
    else if (verdict === 'review') {
      m.slot.phase = 'review'
      this.record(m,'review',label,rule)
    } else this.arm(m,false,rule)
    return true
  }

  arm(m, approved, reason) {
    Object.assign(m.slot,{phase:'armed',approved,go:this.now+1050})
    this.record(m,approved ? 'approved' : 'armed',book[m.slot.cue].label,reason)
  }

  apply(m) {
    const {cue,approved,generation} = m.slot
    if (generation !== m.generation || this.held || m.state !== 'running') return
    const {verdict,rule} = assess(m.id,cue,this.scene)
    if (verdict === 'block') return this.isolate(m,'Output blocked',rule)
    if (verdict === 'skip') return this.finish(m,'skipped',book[cue].label,rule)
    if (verdict === 'review' && !approved) return this.isolate(m,'Missing sign-off',rule)
    const patch = Object.freeze({...book[cue].patch})
    this.scene = change(this.scene,patch,this.now,m.elapsed)
    m.last = cue
    this.finish(m,'applied',book[cue].label,approved ?
      'The operator cleared this exact cue. The booth rechecked it before release.' :
      'The role and live scene still match the approved cue book.',{patch})
  }

  finish(m,kind,label,reason,fields) {
    this.record(m,kind,label,reason,fields)
    m.slot = null
    m.due = this.now + m.interval
  }

  decide(id,job,yes) {
    const m = this.crew.get(id)
    if (m?.state !== 'running' || m.slot?.phase !== 'review' || m.slot.job !== job) return false
    const {cue} = m.slot
    m.reviewed[cue] = this.now
    if (yes) this.arm(m,true,'The operator approved this cue. It can still be stopped before release.')
    else this.finish(m,'denied',book[cue].label,'Operator refused the request. The earlier stage picture stays.')
    return true
  }

  isolate(m,label,reason) {
    m.state = 'isolated'
    m.generation++
    this.record(m,'blocked',label,reason)
    m.slot = null
    m.injected = false
  }

  hold() {
    this.held = !this.held
    this.record(null,this.held?'held':'resumed',this.held?'Show held':'Show resumed',
      this.held?'Operator froze the show clock and all releases.':'Operator restarted the show clock.')
  }

  control(id,action) {
    const m = this.crew.get(id)
    if (!m) return false
    if (action === 'pause' && m.state === 'running') {
      m.pausedAt = this.now
      m.state = 'paused'
      this.record(m,'paused','Agent paused','Operator froze this role, including any queued release.')
    } else if (action === 'resume' && m.state === 'paused') {
      const elapsed = this.now - m.pausedAt
      m.due += elapsed
      if (m.slot?.go != null) m.slot.go += elapsed
      if (m.slot) m.slot.sent += elapsed
      m.state = 'running'
      this.record(m,'resumed','Agent resumed','Operator released this role. The other clocks were unaffected.')
    } else if (action === 'kill' && m.state !== 'killed') {
      m.state = 'killed'
      m.generation++
      this.record(m,'killed','Agent killed',m.slot ?
        'Operator cancelled the open task and revoked its release authority.' :
        'Operator revoked this worker’s access. Other roles continue.')
      m.slot = null
      m.injected = false
    } else if (action === 'restart' && m.state === 'killed') {
      m.generation++
      m.state = 'running'
      m.due = this.now
      this.record(m,'restart','Fresh worker','Operator restored the clean cue sheet. Costs and prior decisions stay on record.')
    } else if (action === 'fault' && id === 'film' && m.state === 'running' && !this.held && !m.injected) {
      if (m.slot) this.finish(m,'skipped','Projection task cancelled','The incident test withdrew the pending projection task.')
      this.record(m,'fault','Bad cue inserted','Operator test replaced the next projection cue with an unapproved sponsor slate.')
      m.generation++
      m.injected = true
      m.due = this.now
    } else return false
    return true
  }
}

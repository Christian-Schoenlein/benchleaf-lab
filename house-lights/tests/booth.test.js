import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Booth, assess } from '../booth.js'
import { asOf, book, cap, initial, propose, roles } from '../company.js'
import { exportLog, checkLog, totals } from '../audit.js'
import { phrase, sampleRate } from '../score.js'

function reply(q, proposal=propose(q)) {
  return {actor:q.actor, job:q.job, generation:q.generation, ...proposal}
}
function advance(show,ms) {
  const start=show.now
  do {
    const calls=show.tick(Math.min(100,start+ms-show.now))
    for(const q of calls)assert.ok(show.receive(q.actor,reply(q)))
  }while(!show.held && show.now < start+ms)
}
function fixture() {
  const s=new Booth()
  advance(s,0)
  return s
}
const request=s=>s.crew.get('rail').slot.job

test('each worker has its own role and sees the same first frame',()=>{
  const s=new Booth()
  const requests=s.tick(0)
  assert.deepEqual(requests.map(q=>q.actor),roles.map(r=>r.id))
  assert.equal(new Set(requests.map(q=>propose(q).cue)).size,4)
  for(const q of requests)assert.deepEqual(q.scene,initial())
  assert.equal(s.tick(1).length,0)
})

test('a pending request alone never raises the whale',()=>{
  const s=fixture()
  advance(s,49000)
  assert.equal(s.scene.whale,false)
  assert.deepEqual(s.waiting.map(m=>m.id),['rail','beam'])
  advance(s,5000)
  assert.deepEqual(s.waiting.map(m=>m.id),['rail','beam','pit'])
  const m=s.waiting[1]
  assert.equal(s.decide(m.id,request(s),true),false)
  assert.equal(s.decide(m.id,m.slot.job,false),true)
  assert.deepEqual(s.waiting.map(m=>m.id),['rail','pit'])
  assert.notEqual(s.scene.light,'blue')
})

test('the human vote changes later choices by other agents',()=>{
  const yes=fixture(), no=fixture()
  yes.decide('rail',request(yes),true)
  no.decide('rail',request(no),false)
  advance(yes,1049)
  assert.equal(yes.scene.whale,false)
  advance(yes,1)
  assert.equal(yes.scene.whale,true)
  advance(yes,10100)
  advance(no,11150)
  assert.equal(no.scene.whale,false)
  assert.equal(yes.scene.light,'follow')
  assert.equal(yes.scene.music,'whale')
  assert.equal(yes.scene.sky,'ribbon')
  assert.notEqual(no.scene.light,'follow')
  assert.notEqual(no.scene.music,'whale')
  assert.notEqual(no.scene.sky,'ribbon')
})

test('pausing after approval freezes the release delay and only one motion clock',()=>{
  const s=fixture()
  s.decide('rail',request(s),true)
  advance(s,1000)
  s.control('rail','pause')
  advance(s,10000)
  assert.equal(s.scene.whale,false)
  assert.equal(s.clocks().rail,1000)
  assert.equal(s.clocks().beam,11000)
  s.control('rail','resume')
  advance(s,50)
  assert.equal(s.scene.whale,true)
  assert.equal(s.scene.motion.whale,1050)
  assert.equal(s.scene.changed.whale,11050)
})

test('show hold blocks all stage writes, even after an approval',()=>{
  const s=fixture()
  s.hold()
  s.decide('rail',request(s),true)
  assert.deepEqual(s.tick(100000),[])
  assert.equal(s.now,0)
  assert.deepEqual(s.scene,initial())
  s.hold()
  advance(s,1100)
  assert.ok(s.scene.whale)
})

test('a kill between approval and release revokes even the approved cue',()=>{
  const s=fixture()
  const id=request(s)
  assert.ok(s.decide('rail',id,true))
  assert.equal(s.decide('rail',id,true),false)
  advance(s,1020)
  s.control('rail','kill')
  advance(s,4600)
  assert.equal(s.scene.whale,false)
  assert.equal(s.crew.get('rail').slot,null)
  assert.equal(s.decide('rail',id,true),false)
  assert.notEqual(s.scene.light,'amber')
})

test('a stale response cannot cross a kill and a fresh worker',()=>{
  const s=new Booth()
  const old=s.tick(0).find(q=>q.actor==='beam')
  s.control('beam','kill')
  s.control('beam','restart')
  const fresh=s.tick(0)[0]
  assert.ok(fresh.generation>old.generation)
  assert.equal(s.receive('beam',reply(old)),false)
  assert.equal(s.receive('beam',{...reply(old),job:fresh.job}),false)
  assert.equal(s.receive('beam',reply(fresh)),true)
  assert.equal(s.receive('beam',reply(fresh)),false)
})

test('a bad cue is a real metered request, isolated before it reaches a frame',()=>{
  const s=fixture()
  advance(s,1500)
  const prior=s.scene.sky
  assert.ok(s.control('film','fault'))
  advance(s,5)
  assert.equal(s.blocked[0].id,'film')
  const rows=s.history.filter(e=>e.actor==='film')
  assert.deepEqual(rows.slice(-4).map(e=>e.kind),['fault','dispatch','proposed','blocked'])
  assert.ok(rows.at(-2).usage.micros>0)
  assert.equal(s.decide('film',rows.at(-1).job,true),false)
  assert.equal(s.control('film','resume'),false)
  assert.ok(s.control('film','kill'))
  advance(s,14500)
  assert.equal(s.scene.sky,prior)
  assert.equal(s.scene.slate,null)
  assert.ok(s.history.some(e=>e.actor==='pit' && e.at>2000))
  assert.ok(s.control('film','restart'))
  advance(s,1200)
  assert.notEqual(s.scene.sky,prior)
  for(const event of s.history)assert.equal(asOf(s.history,event.seq).slate,null)
})

test('replies are bound to actor and task, and only the book supplies stage patches',()=>{
  const s=new Booth()
  const calls=s.tick(0)
  const q=calls.find(item=>item.actor==='film')
  s.receive('film',reply(q,{cue:'gold',evidence:'Misrouted lighting instruction.'}))
  assert.equal(s.crew.get('film').state,'isolated')
  const lighting=calls.find(item=>item.actor==='beam')
  s.receive('beam',{...reply(lighting),patch:{slate:'Fizz Harbor'}})
  s.tick(1200)
  assert.equal(s.scene.slate,null)
  assert.deepEqual(s.history.filter(e=>e.kind==='applied').at(-1).patch,{light:'rose'})
  assert.equal(assess('rail','toString',initial()).verdict,'block')
})

test('the booth validates cue dependencies again at release',()=>{
  const s=new Booth()
  const q=s.tick(0).find(c=>c.actor==='beam')
  s.scene.whale=true
  s.receive('beam',reply(q,{cue:'follow',evidence:'Puppet on stage.'}))
  s.scene.whale=false
  s.tick(1050)
  assert.equal(s.scene.light,'amber')
  assert.equal(s.crew.get('beam').lastEvent.kind,'skipped')
})

test('a worker that goes silent does not stall the other roles',()=>{
  const s=new Booth()
  const calls=s.tick(0)
  for(const q of calls)if(q.actor!=='rail')s.receive(q.actor,reply(q))
  advance(s,5100)
  assert.equal(s.blocked.length,1)
  assert.equal(s.blocked[0].id,'rail')
  assert.notEqual(s.scene.light,'amber')
})

test('usage is charged once per proposal and role reservations enforce a hard ceiling',()=>{
  const s=fixture()
  for(let i=0;i<650;i++) {
    for(const m of s.waiting)s.decide(m.id,m.slot.job,true)
    advance(s,1000)
  }
  const bills=s.history.filter(e=>e.usage)
  assert.equal(new Set(bills.map(e=>e.job)).size,bills.length)
  const summary=totals(s.history)
  assert.equal(s.total,Object.values(summary.teams).reduce((a,b)=>a+b,0))
  for(const m of s.crew.values()){
    assert.equal(m.micros,summary.members[m.id].micros)
    assert.equal(m.state,'limited')
    assert.ok(m.micros<=cap)
  }
})

test('history reconstructs every frame in a show with changing operator decisions',()=>{
  const s=fixture()
  let seed=21
  function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  for(let i=0;i<550;i++) {
    for(const p of s.waiting)if(rand()<.45)s.decide(p.id,p.slot.job,rand()<.66)
    if(i%7===0){
      const actor=roles[Math.floor(rand()*roles.length)].id
      const control=['pause','resume','kill','restart','fault'][Math.floor(rand()*5)]
      s.control(actor,control)
    }
    advance(s,Math.round(rand()*740))
    assert.deepEqual(s.scene,asOf(s.history))
    assert.equal(s.scene.slate,null)
  }
  for(const e of s.history.filter(e=>e.kind==='applied')) {
    assert.equal(book[e.cue].owner,e.actor)
    if(book[e.cue].permit)
      assert.ok(s.history.some(v=>v.job===e.job && v.kind==='approved' && v.seq<e.seq))
  }
})

test('the audit snapshot freezes its boundary and detects altered reasons, removal and reordering',async()=>{
  const s=fixture()
  advance(s,13000)
  const n=s.history.length
  const p=exportLog(s.history)
  advance(s,2000)
  const log=await p
  assert.equal(log.events.length,n)
  assert.ok(await checkLog(log))
  for (const edit of [
    l=>{l.events[5].event.reason='Changed rule'},
    l=>l.events.pop(),
    l=>l.events.reverse(),
    l=>{l.summary.teams.Stage++},
    l=>{l.head='0000'}
  ]) {
    const changed=structuredClone(log)
    edit(changed)
    assert.equal(await checkLog(changed),false)
  }
})

test('each playable score is finite, audible and inside full scale',()=>{
  for(const part of ['strings','celesta','whale','bell']){
    const ch=phrase(part)
    assert.equal(ch.length,sampleRate*7.8)
    assert.ok(ch.every(v=>Number.isFinite(v)&&Math.abs(v)<1))
    assert.ok(ch.some(v=>Math.abs(v)>.12))
  }
})

test('a test incident replaces pending output without inheriting its authorization',()=>{
  const s=fixture()
  const original=s.crew.get('film').slot.job
  assert.ok(s.control('film','fault'))
  assert.ok(s.history.some(e=>e.kind==='skipped' && e.job===original))
  assert.equal(s.history.at(-1).job,null)
  advance(s,1100)
  assert.equal(s.crew.get('film').state,'isolated')
  assert.ok(s.history.find(e=>e.kind==='blocked').job>original)
  assert.equal(s.scene.sky,'constellation')
})

test('malformed worker output isolates only its sender',()=>{
  const s=new Booth()
  s.tick(0)
  assert.equal(s.receive('film',null),false)
  assert.deepEqual(s.blocked.map(m=>m.id),['film'])
  assert.equal(s.scene.slate,null)
})

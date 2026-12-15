import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { analyze, plan, splice, preference } from '../infer.js'
import { readWav, render, writeWav } from '../audio.js'

const raw = readFileSync(new URL('../sample/tickle.wav', import.meta.url))
const source = readWav(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
const report = analyze(source)
const target = source.rate * 15
const choose = (next, remove = next.remove) => ({...splice(next.gap, remove, source.rate), offered: next.remove})
const digest = channel => createHash('sha256').update(channel).digest('hex')

test('the credited excerpt is 16.350 s of 48 kHz mono tape', () => {
  assert.equal(digest(raw), '4ebaacbbc6749666094e994449338355b94fa7ca2555b2674bffd5b389b44e0e')
  assert.equal(source.channels.length, 1)
  assert.equal(source.rate, 48000)
  assert.equal(source.length, 784800)
})

test('the first fit uses one quiet splice and leaves both adjacent phrases intact', () => {
  assert.equal(report.gaps.length,4)
  const {next,count} = plan(report,target)
  assert.equal(count,1)
  assert.equal(next.remove,64800)
  assert.equal(next.gap.length/source.rate, 2.08)
  assert.ok(next.at > 1.8*source.rate && next.at+next.remove+next.fade < 3.64*source.rate)
  assert.equal(next.fade,576)
  const fingerprint = digest(source.channels[0])
  const mix = render(source,[choose(next)])
  assert.equal(mix.length, target)
  assert.equal(digest(source.channels[0]),fingerprint)
  assert.deepEqual(mix.channels[0].subarray(0,next.at), source.channels[0].subarray(0,next.at))
  assert.deepEqual(mix.channels[0].subarray(next.at+next.fade), source.channels[0].subarray(next.at+next.remove+next.fade))
})

test('protecting the first beat yields a different exact fit with no repeats', () => {
  const opening = plan(report,target).next
  const decisions = [choose(opening,0)]
  const protectedEnd = opening.gap.to
  for (let i=0; i<3; i++) {
    const {next,count} = plan(report,target,decisions)
    assert.equal(count,3-i)
    assert.ok(next.at > protectedEnd)
    assert.ok(!decisions.some(edit => edit.id === next.id))
    decisions.push(choose(next))
  }
  const done = plan(report,target,decisions)
  assert.equal(done.next,null)
  assert.equal(done.current, target)
  const mix = render(source,decisions)
  assert.equal(mix.length, target)
  assert.deepEqual(mix.channels[0].subarray(0,protectedEnd),source.channels[0].subarray(0,protectedEnd))
  assert.deepEqual(plan(report,target,decisions.slice(0,0)).next,opening)
})

test('editing the budget or changing the first trim replans in samples', () => {
  const easy = plan(report,16*source.rate)
  const opening = plan(report,target).next
  assert.equal(easy.next.remove,16800)
  assert.equal(easy.count,1)
  const small = choose(opening,source.rate)
  const p = plan(report,target,[small])
  assert.equal(p.need,16800)
  assert.equal(p.next.remove,16800)
  assert.notEqual(p.next.id,opening.id)
  assert.equal(plan(report,target,[small,choose(p.next)]).current,target)
  assert.equal(plan(report,source.length).next,null)
  assert.equal(plan(report,18*source.rate).next,null)
})

test('the feedback kernel gives similar pauses stronger protection and forgets on undo', () => {
  const byId = new Map(report.gaps.map(gap=>[gap.id,gap]))
  const opening = plan(report,target).next
  const held = [choose(opening,0)]
  assert.ok(preference(report.gaps[1],held,byId) > preference(report.gaps[2],held,byId))
  assert.ok(preference(report.gaps[1],held,byId) > preference(report.gaps[1],[choose(opening)],byId))
  assert.equal(preference(report.gaps[1],[],byId),0)
})

test('an impossible slot stops with an explicit shortfall instead of swallowing speech', () => {
  const decisions = []
  const short = 4*source.rate
  const first = plan(report,short)
  for (let i=0; i<report.gaps.length; i++) {
    const {next} = plan(report,short,decisions)
    assert.ok(next.remove <= next.gap.max)
    decisions.push(choose(next))
  }
  const done = plan(report,short,decisions)
  assert.equal(done.next,null)
  assert.equal(done.current,source.length-first.capacity)
  assert.ok(done.need>0)
})

function synthetic(rate, duration, regions, noise=.002, seed=3) {
  const length = Math.round(duration*rate)
  const ch = new Float32Array(length)
  for (let i=0; i<length; i++) {
    seed = (1664525*seed+1013904223)>>>0
    const t=i/rate
    const voiced = regions.some(([a,b])=>t>=a && t<b)
    ch[i] = (seed/4294967296-.5)*noise + (voiced ? .2*Math.sin(2*Math.PI*320*t) : 0)
  }
  return {channels:[ch], rate, length}
}

test('one second of room tone still registers on a twelve second voice track', () => {
  for (const noise of [0,.001,.01,.03]) {
    const take = synthetic(16000,12,[[0,1.6],[2.6,12]],noise)
    const {gaps} = analyze(take)
    assert.equal(gaps.length,1)
    assert.ok(gaps[0].from>=1.6*take.rate && gaps[0].to<=2.6*take.rate)
  }
})

test('abstains on continuous signal, dead air and unbounded lead-ins', () => {
  for (const r of [synthetic(8000,4,[],0),synthetic(8000,4,[[0,4]]),
    synthetic(8000,4,[[1,2]]),synthetic(8000,4,[[0,1],[1.3,4]]),
    synthetic(8000,4,[],.08)]) assert.equal(analyze(r).gaps.length,0)
})

test('a brief transient or a high-frequency burst inside quiet tape cannot be cut through', () => {
  for (const duration of [1,800]) {
    const t=synthetic(16000,4,[[0,1],[3,4]])
    for (let i=0;i<duration;i++) t.channels[0][32000+i]=.11*Math.cos(2*Math.PI*5000*i/16000)
    const gaps=analyze(t).gaps
    assert.ok(gaps.length>0)
    assert.ok(gaps.every(g=>g.to <= 32000 || g.from >= 32000+duration))
  }
})

test('anti-phase stereo is analyzed channel by channel, including a one-sided word', () => {
  const take = synthetic(22050,5,[[0,1],[4,5]])
  const other = synthetic(22050,5,[[0,1],[1.8,3.2],[4,5]])
  take.channels.push(other.channels[0].map(x=>-x))
  const {gaps}=analyze(take)
  assert.equal(gaps.length,2)
  assert.ok(gaps[0].to<=1.8*take.rate && gaps[1].from>=3.2*take.rate)
})

test('deterministic sweep over changing clocks and shifts never crosses a marked word', () => {
  for (let i=0; i<48; i++) {
    const rate=[8000,11025,16000,22050,44100,48000,96000][i%7]
    const edge=.5+(i%11)*.047
    const end=edge+.66+(i%7)*.09
    const t=synthetic(rate,end+.92,[[0,edge],[end,end+.92]],i%2?.002:0,i+6)
    const r=analyze(t)
    const goal=t.length-Math.floor(.1423*rate)
    const {next}=plan(r,goal)
    assert.ok(next && next.at>edge*rate && next.at+next.remove+next.fade<end*rate)
    const mix=render(t,[next])
    assert.equal(mix.length, goal)
    assert.equal(readWav(writeWav(mix)).rate,rate)
  }
})

test('holding a long beat can change the next choice even with the same remaining candidates', () => {
  const take = synthetic(16000,10,[[0,1],[2.9,4],[5.75,7],[7.85,10]],0)
  const r = analyze(take)
  const budget = take.length - take.rate * .2
  const opening = plan(r,budget).next
  const withoutFeedback = plan({...r, gaps:r.gaps.slice(1)}, budget).next
  const withFeedback = plan(r,budget,[{id:opening.id, remove:0, offered:opening.remove}]).next
  assert.equal(opening.id,r.gaps[0].id)
  assert.equal(withoutFeedback.id,r.gaps[1].id)
  assert.equal(withFeedback.id,r.gaps[2].id)
  assert.equal(withFeedback.remove, withoutFeedback.remove)
})

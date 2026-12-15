import test from 'node:test';
import assert from 'node:assert/strict';
import {
  apply, initialWorld, clockEvent, newRun, replay, schedule, anchor, signal, solve,
  incidents, places, lanes, route, isFinished, clock, waiting
} from '../voyage.mjs';

const forecast = (s,boat='plan') => schedule(s[boat],s.at,s.world).eta;
const final = s => apply(s,clockEvent(200));
const original = ['AB','B','BC','C','CF'];
test('dry run starts with a bag and delivers the whole mail run', () => {
  const vessel = newRun();
  assert.equal(forecast(vessel),42);
  assert.deepEqual(vessel.plan.keys,original);
  const completed = final(vessel);
  assert.deepEqual(completed.plan,completed.fixed);
  assert.equal(completed.plan.mask,7);
  assert.equal(completed.at,42);
  assert.ok(isFinished(completed));
  assert.equal(completed.plan.arrived,42);
  assert.equal(advance(200,completed).at,42);
  assert.equal(clock(77),'09:17');
});
const advance = (n,s) => apply(s,clockEvent(n));
test('notice diverts around a closed lane before departure, with the original still waiting', () => {
  const a = newRun(), b = apply(a,incidents.cut()[0]);
  assert.deepEqual(a,newRun());
  assert.deepEqual(b.plan.keys,['AK','KB','B','BC','C','CF']);
  assert.deepEqual(b.fixed.keys,original);
  assert.equal(waiting(b.fixed,b),35);
  assert.deepEqual([forecast(b),forecast(b,'fixed')],[47,77]);
  const c = advance(14,b);
  assert.equal(c.fixed.moving,null);
  assert.equal(c.plan.moving.key,'KB');
  const end = final(c);
  assert.equal(end.plan.arrived,47);
  assert.equal(end.fixed.arrived,77);
  assert.deepEqual(end,final(b));
});
test('a late collection reverses the order of the post stops', () => {
  const s = replay(incidents.post());
  assert.deepEqual(route(s.plan.keys,'A'),['A','C','B','F']);
  assert.equal(forecast(s),49);
  assert.equal(forecast(s,'fixed'),58);
  const end = final(s);
  for(const b of [end.plan,end.fixed]){
    assert.ok(b.log.find(t=>t.key==='B').begin>=36);
  }
  assert.equal(end.trace.length,1);
});
test('a wrong forecast is costly. Commit the crossing, preserve the mail and await authority', () => {
  const s = replay(incidents.correction());
  assert.equal(s.at,13);
  assert.equal(s.plan.moving.to,'K');
  assert.equal(s.hold,'docking');
  assert.deepEqual([forecast(s),forecast(s,'fixed')],[58,45]);
  const paused = final(s);
  assert.equal(paused.hold,'stopped');
  assert.equal(paused.at,18);
  assert.equal(paused.plan.pos,'K');
  assert.equal(paused.plan.mask,1);
  assert.deepEqual(paused,advance(1,paused));
  const onward = apply(paused,{type:'release'});
  assert.equal(onward.train,80);
  const end = final(onward);
  assert.deepEqual([end.plan.arrived,end.fixed.arrived],[58,45]);
  assert.deepEqual(end.plan.log.filter(t=>t.load).map(t=>t.key),['A','B','C']);
  assert.equal(end.trace.length,3);
  assert.throws(()=>apply(end,{type:'release'}));
});
test('stale or unconfirmed notices cause no movement or route change', () => {
  const s = replay(incidents.cut());
  const stale = apply(s,signal(s,'AB',12));
  assert.equal(stale.trace.at(-1).kind,'stale');
  const g = apply(stale,signal(s,'KB',100,'observer'));
  assert.equal(g.trace.at(-1).kind,'unconfirmed');
  assert.deepEqual(g.world,s.world);
  assert.deepEqual(g.plan,s.plan);
  assert.equal(g.hold,null);
});
test('a report cannot move an underway boat or reopen a completed collection', () => {
  const s = advance(6,newRun()), changed = apply(s,signal(s,'AB',55));
  assert.deepEqual(s.plan,changed.plan);
  assert.equal(changed.trace[0].kind,'same');
  const atDock = advance(4,changed);
  const load = apply(atDock,signal(atDock,'B',24));
  assert.equal(waiting(load.plan,load),4);
  const completed = advance(5,load);
  assert.equal(completed.plan.mask,3);
  assert.deepEqual(apply(completed,signal(completed,'B',44)).plan,completed.plan);
});
test('no departure can save a late bag, but an earlier new observation can release the hold', () => {
  const s = apply(newRun(),signal(newRun(),'B',100));
  assert.equal(s.hold,'stopped');
  assert.throws(()=>apply(s,{type:'release'}));
  const newer = apply(s,signal(s,'B',0));
  assert.equal(newer.hold,'stopped');
  const amended=apply(s,{...signal(s,'B',0),revision:1});
  assert.equal(amended.hold,null);
  const corrected = apply(newRun(),{...signal(newRun(),'C',100),issued:8});
  const safe = apply(corrected,signal(corrected,'C',24));
  assert.equal(safe.hold,null);
  assert.equal(safe.trace.at(-1).kind,'release');
});
test('malformed logs fail as a unit',()=>{
  const s = newRun();
  for(const bad of [null,{},'xx',clockEvent(-1),clockEvent(0),clockEvent(1.11),
    signal(s,'QQ',45),signal(s,'B',-1),signal(s,'C',121),signal(s,'AB',18,'post'),
    {...signal(s,'BC',18),issued:11}, {...signal(s,'BC',18),facts:[]}])
    assert.throws(()=>replay([bad]));
  assert.throws(()=>replay(null));
  assert.throws(()=>replay(Array(401).fill(clockEvent(1))));
});

// Independent oracle. Expand all legal moves minute by minute, including an
// explicit wait step. No priority queue or production journey helpers.
function oracle({pos,at,mask},world) {
  const times = Array.from({length:220},()=>new Set());
  times[at].add(pos+mask);
  for(let m=at;m<200;m++) {
    for(const state of times[m]) {
      const [spot,b]=state;
      const bags=Number(b);
      if(spot==='F' && bags===7) return m;
      times[m+1].add(state);
      const bit = {A:1,B:2,C:4}[spot];
      if(bit && !(bags&bit) && world.ready[spot]<=m) times[m+1].add(spot+(bags|bit));
      for(const [section,[,length]] of Object.entries(lanes)){
        if (section.includes(spot) && m>=world.closed[section]) {
          times[m+length].add(section.replace(spot,'')+b);
        }
      }
    }
  }
  throw Error('Oracle did not finish');
}
let seed=44809;
function random(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
test('search agrees with 600 time-expanded exhaustive worlds',()=>{
  const ids = Object.keys(places);
  for(let i=0;i<600;i++){
    const w=initialWorld();
    for(const k in w.closed) if(random(3)) w.closed[k]=random(88);
    w.ready.B=random(67);
    w.ready.C=random(67);
    const start={pos:ids[random(ids.length)],mask:[1,3,5,7][random(4)],at:10+random(25)};
    const best=solve(start,w);
    assert.equal(best.eta,oracle(start,w));
    assert.equal(schedule({...start,arrived:null,keys:best.keys},start.at,w).eta,best.eta);
    assert.ok(best.explored<=32);
  }
});
test('event replay and committed plans survive randomized interruptions',()=>{
  for(let i=0;i<100;i++){
    let s = newRun(), actions=[];
    for(let n=0;n<12 && s.plan.arrived===null;n++) {
      if(s.hold==='stopped') break;
      const pool = [...Object.keys(lanes),'B','C'];
      const e = n%2 ? clockEvent(1+random(7)) : signal(s,pool[random(pool.length)],s.at+random(39));
      const prev=structuredClone(s),oldAnchor=anchor(s.plan,s.at);
      const next=apply(s,e);
      assert.deepEqual(s,prev);
      if(e.type==='report'){
        assert.deepEqual(anchor(next.plan,next.at),oldAnchor);
        assert.equal(forecast(next),solve(oldAnchor,next.world).eta);
      }
      actions.push(e);
      s=next;
    }
    assert.deepEqual(s,replay(JSON.parse(JSON.stringify(actions))));
  }
});

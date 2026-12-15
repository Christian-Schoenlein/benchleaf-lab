// Minutes since 08:00, local to the fictional islands. Lanes work in both directions.
// A closure stops new departures. Once a skipper has left, that crossing is committed.
export const places = {
  O: {name:'Post office', x:56, y:221},
  A: {name:'Anchor Bay', x:203, y:295, bit:1},
  K: {name:'Hook buoy', x:298, y:103},
  B: {name:'Gull Point', x:497, y:166, bit:2},
  C: {name:'Salt Quay', x:538, y:414, bit:4},
  F: {name:'Rail Pier', x:821, y:265},
  L: {name:'South buoy', x:306, y:480},
  D: {name:'The Narrows', x:744, y:451}
};
export const lanes = {
  OA:['Mail run', 9], AB:['Short Cut',10], AK:['Hook Sound',8], KB:['North Run',7],
  AC:['Seal Reach',15], AL:['South Passage',8], LC:['Salt Reach',10],
  BC:['Bell Channel',10], BF:['East Reach',12], CF:['Pier Channel',10],
  CD:['Grey Rock',7], DF:['Rail Sound',8]
};
export const nodes = Object.keys(places);
export const names = Object.fromEntries(nodes.map(id => [id,places[id].name]));
export const departures = [52,80];
export const start = 10;
const pad = num => String(num).padStart(2, '0');
export const clock = n => pad(8 + Math.floor(n / 60)) + ':' + pad(n % 60);
export const keyFor = (from, to) => Object.hasOwn(lanes,from+to) ? from+to : to+from;
export const nextStop = (key,id) => key[0] === id ? key[1] : key[0];
export const count = mask => [1,2,4].filter(i => mask & i).length;
export const initialWorld = () => ({
  closed: Object.fromEntries(Object.keys(lanes).map(e => [e,0])),
  ready: {A:0, B:0, C:0}, stamps:{}
});
const guard = (condition, msg) => {if(!condition) throw new RangeError(msg)};

function dispatch(key, {pos, mask, at}, w) {
  const load = key.length === 1;
  if (load) {
    guard(pos === key && places[key].bit && !(places[key].bit & mask), 'Bag already aboard or not here');
  } else {
    guard(Object.hasOwn(lanes,key) && key.includes(pos),'Channel disconnected');
  }
  const to = load ? key : nextStop(key,pos);
  const begin = Math.max(at,load ? w.ready[pos] : w.closed[key]);
  const end = begin + (load ? 1 : lanes[key][1]);
  return {key,load,from:pos,to,begin,end,wait:begin-at};
}
function complete(before, task) {
  return {at:task.end, pos:task.to, mask:before.mask | (task.load ? places[task.to].bit : 0)};
}
const finished = a => a.pos === 'F' && a.mask === 7;

// Time-dependent shortest path on (berth, collected bags). For a fixed report,
// leaving later can never arrive earlier on one edge, so earliest arrival dominates.
export function solve(anchor, world) {
  const open = [{...anchor,keys:[]}], visited = new Set();
  while(open.length) {
    open.sort((a,b) => a.at-b.at || a.keys.length-b.keys.length);
    const step = open.shift(), token = step.pos+step.mask;
    if (visited.has(token)) continue;
    visited.add(token);
    if (finished(step)) return {keys:step.keys, eta:step.at, explored:visited.size};
    const options = Object.keys(lanes).filter(k => k.includes(step.pos));
    if (places[step.pos].bit && !(step.mask & places[step.pos].bit)) options.unshift(step.pos);
    for(const key of options) {
      const after = complete(step,dispatch(key, step, world));
      open.push({...after,keys:[...step.keys,key]});
    }
  }
  throw Error('Disconnected timetable');
}
export function anchor(boat, at) {
  if (boat.arrived !== null) return {at:boat.arrived,pos:boat.pos,mask:boat.mask};
  return boat.moving ? complete(boat,boat.moving) : {at,pos:boat.pos,mask:boat.mask};
}
export function schedule(boat, at, world) {
  let a = anchor(boat,at);
  const steps = boat.moving ? [boat.moving] : [];
  for(const key of boat.keys) {
    const task = dispatch(key,a,world);
    steps.push(task);
    a = complete(a,task);
  }
  guard(finished(a),'An undelivered bag remains');
  return {eta:a.at, steps};
}
export function newRun(){
  const world = initialWorld();
  const first = {at:start,pos:'A',mask:1};
  const proposed = solve(first,world);
  const boat = () => ({
    pos:first.pos, mask:first.mask, keys:[...proposed.keys], moving:null, arrived:null,
    log:[dispatch('OA',{pos:'O',at:0,mask:0},world),dispatch('A',{pos:'A',at:9,mask:0},world)]
  });
  return {at:start,train:departures[0],world,plan:boat(),fixed:boat(),trace:[],hold:null};
}
export function route(keys, pos) {
  return [pos,...keys.filter(k=>k.length===2).map(key => (pos=nextStop(key,pos)))];
}
export const isFinished = s => s.plan.arrived !== null && s.fixed.arrived !== null;
export const waiting = (boat, s) => {
  if(boat.moving || boat.arrived !== null) return 0;
  return dispatch(boat.keys[0],anchor(boat,s.at),s.world).wait;
};
function move(boat,at,until,world){
  if(boat.arrived !== null) return;
  while(boat.keys.length || boat.moving) {
    if(!boat.moving) {
      const task = dispatch(boat.keys[0],{...boat,at},world);
      if (task.begin >= until) return;
      // Dwell starts at the last arrival, even if the UI advanced one minute at a time.
      task.wait = task.begin - boat.log.at(-1).end;
      boat.moving = task;
      boat.keys.shift();
    }
    const task = boat.moving;
    if(task.end > until) return;
    const final = complete(boat,task);
    at = final.at;
    boat.mask = final.mask;
    boat.pos = final.pos;
    boat.log.push(task);
    boat.moving = null;
    if(finished(boat)) {boat.arrived = at; return}
  }
}

function advance(s, minutes) {
  guard(Number.isInteger(minutes) && minutes > 0 && minutes <= 200,'Expected whole minutes');
  if (isFinished(s) || s.hold === 'stopped') return;
  const cap = s.hold ? s.plan.moving.end :
    Math.max(...[s.plan,s.fixed].map(b => schedule(b,s.at,s.world).eta));
  const until = Math.min(cap,s.at+minutes);
  move(s.plan,s.at,until,s.world);
  move(s.fixed,s.at,until,s.world);
  s.at = until;
  if(s.hold && !s.plan.moving) s.hold = 'stopped';
}

function handleReport(s, e) {
  const {at,plan,world} = s;
  guard(plan.arrived === null,'Mail already delivered');
  guard(['harbour','post','observer'].includes(e.author),'Unknown reporter');
  guard(Array.isArray(e.facts) && e.facts.length>=1 && e.facts.length<=8,'Missing observation');
  guard(Number.isInteger(e.issued) && e.issued >= 0 && e.issued <= at,'Bad report time');
  const revision = e.revision ?? 0;
  guard(Number.isInteger(revision) && revision>=0 && revision<1000,'Bad revision');
  const stamp = e.issued*1000 + revision;
  const ids = new Set();
  for(const {key,until} of e.facts){
    const edge = Object.hasOwn(lanes,key);
    guard(typeof key==='string' && (edge || Object.hasOwn(world.ready,key)),'Bad report location');
    guard(!ids.has(key),'Duplicate observation');
    ids.add(key);
    guard(e.author==='observer' || e.author===(edge?'harbour':'post'),'Wrong source for that observation');
    guard(Number.isInteger(until) && until>=0 && until<=120,'Out of range');
  }
  const before = schedule(plan,at,world);
  const entry = {at, author:e.author, issued:e.issued, revision, facts:e.facts.map(x=>({...x})), before:before.eta};
  const report = extra => s.trace.push({...entry,...extra});
  if (e.author==='observer') return report({kind:'unconfirmed'});
  if(e.facts.some(f => stamp <= (world.stamps[f.key] ?? -1))) return report({kind:'stale'});
  for(const {key,until} of e.facts) {
    if(Object.hasOwn(lanes,key)) world.closed[key] = until;
    else world.ready[key] = until;
    world.stamps[key] = stamp;
  }
  const keep = schedule(plan,at,world).eta;
  const from = anchor(plan,at);
  const best = solve(from,world);
  const old = route(plan.keys,from.pos);
  // A tie cannot justify changing a committed order. A held plan is checked
  // against the clock even if only an unrelated bulletin was received.
  const changed = best.eta < keep;
  if(changed) plan.keys = best.keys;
  const pick = changed ? best.eta : keep;
  const wasHeld = !!s.hold;
  s.hold = pick > s.train ? (plan.moving ? 'docking' : 'stopped') : null;
  let kind = changed ? 'divert' : keep !== entry.before ? 'retime' : 'same';
  if(s.hold) kind = 'hold';
  else if(wasHeld) kind = 'release';
  report({kind, keep, pick, old, updated:route(plan.keys,from.pos),
    explored:best.explored, committed:plan.moving ? plan.moving.to : null, train:s.train,
    fixed:schedule(s.fixed,at,world).eta});
}
export function apply(previous, action) {
  const s = structuredClone(previous);
  switch(action?.type) {
    case 'time': advance(s,action.minutes); break;
    case 'report': handleReport(s,action); break;
    case 'release': {
      const eta = schedule(s.plan,s.at,s.world).eta;
      guard(s.hold && s.train===departures[0] && eta<=departures[1],'No later connection within reach');
      s.train = departures[1];
      s.hold = null;
      s.trace.push({kind:'train', at:s.at, pick:eta, train:s.train});
      break;
    }
    default: throw Error('Unsupported event');
  }
  return s;
}
export function replay(actions) {
  guard(Array.isArray(actions) && actions.length<=400,'Invalid voyage length');
  return actions.reduce(apply,newRun());
}
export const signal = (s,key,until,author=key.length===2?'harbour':'post') =>
  ({type:'report',author,issued:s.at,facts:[{key,until}]});
export const clockEvent = minutes => ({type:'time',minutes});
export const incidents = {
  cut: () => [signal(newRun(),'AB',45)],
  post: () => [signal(newRun(),'B',36)],
  correction: () => [
    signal(newRun(),'AB',45),clockEvent(3),
    {type:'report',author:'harbour',issued:13,facts:[{key:'AB',until:13},{key:'KB',until:65}]}
  ]
};

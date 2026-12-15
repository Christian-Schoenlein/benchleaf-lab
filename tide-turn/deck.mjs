import {
  apply, replay, schedule, signal, clock, waiting, newRun, clockEvent, incidents,
  isFinished, places, lanes, names, count, departures, start
} from './voyage.mjs';
import {draw, position} from './chart.mjs';
const $=id=>document.getElementById(id);
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const fixedKey='tide-turn:log:v1';
const fmt=n=>n+' min';
let actions=[],s=newRun(),speed=1,playing=false,frame=0,last=0;
let recording=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let persistent=true;
function notify(msg=''){$('status').textContent=msg || (persistent?'':'Storage unavailable. This trip lasts until you close the page.')}
try {
  const serialized=localStorage.getItem(fixedKey);
  if(serialized){
    const checked=JSON.parse(serialized);
    s=replay(checked);
    actions=checked;
  }
} catch {notify('The saved trip could not be read. Starting at Anchor Bay.')}
function persist(){
  try{localStorage.setItem(fixedKey,JSON.stringify(actions));persistent=true}
  catch{persistent=false}
  notify();
}
function dispatch(e){
  const next=apply(s,e);
  if(e.type==='time' && actions.at(-1)?.type==='time') actions.at(-1).minutes+=next.at-s.at;
  else if(e.type!=='time' || next.at>s.at) actions.push(e.type==='time'?clockEvent(next.at-s.at):e);
  s=next;
  if(isFinished(s)||s.hold==='stopped') stop();
  persist();
  render(e.type!=='time');
}
function scenario(code){
  stop();
  recording=null;
  actions=code?incidents[code]():[];
  s=replay(actions);
  persist();
  render(true);
}
// A replay never replaces the saved voyage. Reports, including a dispatcher's
// prior decisions, are re-applied at their original timestamps in log order.
function replayStep(skip=false) {
  const cmd=recording[0];
  const advance=cmd.type==='time';
  let duration=1;
  if(skip && advance) {
    const next = ['plan','fixed'].flatMap(id=>{
      const task=schedule(s[id],s.at,s.world).steps[0];
      return task?[task.begin-s.at,task.end-s.at]:[];
    }).filter(t=>t>0);
    duration=Math.min(cmd.minutes,...next);
  }
  s=apply(s,advance ? clockEvent(duration) : cmd);
  if(!advance || (cmd.minutes-=duration)===0)recording.shift();
  if(!recording.length){recording=null;stop()}
  render(!advance || !recording);
}
function stop(){
  playing=false;
  cancelAnimationFrame(frame);
  frame=0;
}
function startMovie(){
  if(playing || isFinished(s) || !recording && s.hold==='stopped') return;
  last=performance.now();
  playing=true;
  render(false);
  frame=requestAnimationFrame(tick);
}
function tick(t){
  if(!playing) return;
  const period=650/speed;
  const elapsed=t-last;
  if(elapsed>=period) {
    // Limit a late frame to one minute. Don't race through events after tab suspension.
    last=t-Math.min(elapsed-period,30);
    if(recording)replayStep();else dispatch(clockEvent(1));
  } else if(!reduced.matches) {
    position(s,Math.max(0,elapsed/period));
  }
  if(playing) frame=requestAnimationFrame(tick);
}
function pause(){
  stop();
  render(false);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden && playing)pause()});
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',e=>{if(e.persisted)pause()});
$('sail').onclick=()=>{
  if(playing){pause();return}
  if(!recording && !actions.length)scenario('cut');
  if(isFinished(s)){
    recording=structuredClone(actions);
    s=newRun();
    render(true);
  }
  if(!recording && s.hold==='stopped'){trainDialog();return}
  startMovie();
};
$('speed').onclick=()=>{
  speed=speed===1 ? 2 : speed===2 ? 4 : 1;
  $('speed').textContent=speed+'×';
  $('speed').setAttribute('aria-label',speed+'× playback. Change speed');
  if(playing)last=performance.now();
};
$('step').onclick=()=>{
  stop();
  if(recording){replayStep(true);return}
  const next=['plan','fixed'].flatMap(id=>{
    const f=schedule(s[id],s.at,s.world).steps[0];
    return f?[f.begin,f.end]:[];
  }).filter(v=>v>s.at);
  if(next.length&&s.hold!=='stopped') dispatch(clockEvent(Math.min(...next)-s.at));
};
$('reset').onclick=()=>{scenario();speed=1;$('speed').textContent='1×';$('speed').setAttribute('aria-label','1× playback. Change speed')};
function vessel(id){
  const b=s[id],fixed=id==='fixed',train=fixed?departures[0]:s.train;
  const {eta,steps}=schedule(b,s.at,s.world);
  const next=steps[0],wait=waiting(b,s);
  const margin=train-eta;
  const tense=b.arrived!==null;
  const hold=!fixed&&s.hold;
  const note=tense?'Delivered at Rail Pier':hold==='stopped'?'Held at '+names[b.pos]:
    wait?'Waiting '+fmt(wait)+' at '+names[b.pos]:next.load?'Loading at '+names[b.pos]:
    (b.moving?'Sailing to ':'Next stop · ')+names[next.to];
  const verdict=hold?'Needs a new train':margin<0?fmt(-margin)+' late':margin===0?'Right on time':fmt(margin)+' early';
  return '<div class="score '+id+'"><div class="label"><i></i>'+(fixed?'Fixed route':'Adaptive route')+'</div>'+
    '<div class="note">'+note+'</div><div class="eta"><b>'+clock(eta)+'</b>'+
    '<span class="'+(margin<0?'warn':'')+'">'+verdict+'</span></div></div>';
}
const titleFor=k=>k.length===1?names[k]:lanes[k][0];
const sourceFor=r=>r.author==='observer'?'Observer':r.author==='post'?'Post office':'Harbour desk';
function facts(r) {
  return r.facts.map(({key,until})=>{
    if(key.length===1)return names[key]+(until>r.at?' ready at '+clock(until):' is ready now');
    return titleFor(key)+(until>r.at?' closed until '+clock(until):' open again');
  }).join('. ')+'.';
}
function recommendation(r){
  if(r.kind==='train')return ['Later train approved','Dispatch moved the mail to the '+clock(r.train)+' service. The fixed boat still aims for 08:52.'];
  if(r.kind==='unconfirmed')return ['Waiting for confirmation','An observer reported a change. Only the harbour desk can close a channel, and only the post office can change a collection.'];
  if(r.kind==='stale')return ['Earlier bulletin ignored','This report is older than or identical to one already on file. The route stays as it was.'];
  if(r.kind==='hold') {
    const t='Even the fastest route reaches Rail Pier at '+clock(r.pick)+', too late for the '+clock(r.train)+'.';
    if(r.committed==='K' && r.facts.length===2)return ['The wrong channel closed','The correction came three minutes into the detour. The orange boat must finish its crossing to Hook buoy. '+t];
    return ['Hold at '+names[r.updated[0]],t+(r.committed?' Finish the current leg first.':' Await a new departure time.')];
  }
  if(r.kind==='same')return ['Stay on course','The updated timetable still favours the current route. No change to arrival.'];
  if(r.kind==='release')return ['Clear to sail','The earlier hold is lifted. The mail can now make the train at '+clock(r.train)+'.'];
  if(r.kind==='retime')return ['Same course, new arrival','A revised wait changes the arrival from '+clock(r.before)+' to '+clock(r.pick)+'. No other route is faster.'];
  const n = r.updated.find((v,i)=>v!==r.old[i]);
  if(n==='K' && r.old[0]==='A' && r.old[1]==='B')return ['Go by Hook buoy',
    (r.keep>r.train?'Waiting for Short Cut would mean missing the train.':'The detour beats the wait at Anchor Bay.')+' Take the north channel to Gull Point.'];
  if(n==='C' && r.updated.indexOf('B')>r.updated.indexOf('C') && r.facts[0].key==='B' && r.facts[0].until>r.at)
    return ['Collect at Salt Quay first','Pick up the southern mail while Gull Point finishes sorting. The swap avoids waiting at the pier.'];
  return ['Divert via '+names[n || r.updated[0]],'Keeping the old route now means arriving at '+clock(r.keep)+'. A different sequence gets the mail there at '+clock(r.pick)+'.'];
}
function explain(r) {
  const [title,why] = recommendation(r);
  const delta=r.keep-r.pick;
  let compare=delta>0?'<span>Against keeping the previous plan</span><b>'+fmt(delta)+' saved</b>':'';
  if(r.kind==='hold'||r.kind==='train'||!Number.isFinite(delta))compare='';
  const warn=r.kind==='hold'||r.kind==='unconfirmed';
  let action='';
  if (s.hold && !recording)action='<button class="primary" data-act="train">Review connection '+icon('arrow')+'</button>';
  return '<div class="result'+(warn?' warning':'')+'"><h3>'+title+'</h3><p>'+
    (r.facts?'<strong>'+facts(r)+'</strong> ':'')+why+'</p>'+
    (compare?'<div class="detail-foot">'+compare+'</div>':'')+action+'</div>';
}
const choices = [
  ['cut','crossing','Close Short Cut','Block the fastest channel until 08:45.'],
  ['post','late','Delay one mailbag','Gull Point needs until 08:36.'],
  ['correction','bad','Send a wrong report','Correct a closure after the boat leaves.']
];
function incidentsMenu(){
  return choices.map(([k,image,title,sub])=>'<button class="incident '+k+'" data-example="'+k+
    '"><span class="spot">'+icon(image)+'</span><span><b>'+title+'</b><small>'+sub+'</small></span>'+icon('arrow')+'</button>').join('');
}
function reports(){
  const last=s.trace.at(-1);
  const arrived=s.plan.arrived!==null;
  $('custom').disabled=!!recording||arrived||actions.length>=393;
  $('radio').textContent=arrived?'Delivery report':last?'Dispatcher’s call':'Change the conditions';
  if(!last && s.at===start && !recording){$('reports').innerHTML=incidentsMenu();return}
  let card='';
  if(recording){
    card=(last?explain(last):'<div class="result"><h3>Recorded trip</h3><p>Watch the same decisions at their original times.</p></div>')+
      '<button class="outline" data-act="exit">Exit replay</button>';
  } else if(arrived){
    const diff=schedule(s.fixed,s.at,s.world).eta-s.plan.arrived;
    card='<div class="result"><h3>Mail delivered at '+clock(s.plan.arrived)+'</h3><p>'+
      'All three bags made the '+clock(s.train)+' train. '+
      (diff>0?'The adaptive boat finished '+fmt(diff)+' ahead.':diff<0?'The fixed route was '+fmt(-diff)+' faster this time.':'Both routes took the same time.')+
      '</p></div>';
  } else if(!last){
    card='<div class="result"><h3>On the original schedule</h3><p>Both boats follow the same plan. Send a custom change now or restart with a sample report.</p></div>';
  } else card=explain(last);
  if(recording){$('reports').innerHTML=card;return}
  $('reports').innerHTML=card+'<div class="more"><button data-act="compare">Compare stops '+icon('arrow')+
    '</button><button data-act="samples">'+icon('redo')+'New run</button></div>';
}
function history(){
  const seq=s.trace.map(r=>{
    const [title,why]=recommendation(r), source=r.kind==='train'?'Dispatch':sourceFor(r);
    const path=k=>k.map(i=>names[i]).join(' → ');
    const detail=r.old?'<details><summary>Inspect the decision</summary><div>Original forecast '+clock(r.before)+
      '</div><div>Keep · '+clock(r.keep)+' · '+path(r.old)+'</div><div>Fastest · '+clock(r.pick)+' · '+path(r.updated)+
      '</div><div>'+r.explored+' distinct berth and mailbag states checked.'+(r.committed?' Locked through '+names[r.committed]+'.':'')+'</div></details>':'';
    return '<article><time>'+clock(r.at)+'</time><div><strong>'+source+' · '+title+'</strong><p>'+
      (r.facts?facts(r)+' ':'')+why+'</p>'+detail+'</div></article>';
  });
  const first='<article><time>08:10</time><div><strong>First bag collected at Anchor Bay</strong><p>Both boats will call at Gull Point, then Salt Quay. Arrival at Rail Pier is due at 08:42.</p></div></article>';
  $('history').innerHTML=seq.reverse().join('')+first;
}
let prior;
function render(rebuild){
  draw(s,playing);
  $('save').disabled=!!recording;
  if(recording){$('flag').hidden=false;$('flag').textContent='Trip replay';$('flag').className='ok'}
  $('comparison').innerHTML=vessel('plan')+vessel('fixed');
  const current=s.plan.arrived!==null?'done':s.hold||s.trace.length|| (s.at===start?'start':'normal');
  if(rebuild||current!==prior){
    prior=current;
    reports();
  }
  if(rebuild) history();
  $('job').textContent=(s.plan.arrived===null?'Catch the ':'Caught the ')+clock(s.train);
  $('objective').textContent=s.train===departures[0]?
   'Get all three mailbags to Rail Pier. Only the orange boat can change its route.':
   'The orange boat has the later connection. The blue boat still aims for 08:52.';
  $('sail').innerHTML=playing?icon('pause')+'Pause':isFinished(s)?icon('redo')+'Replay':
    !recording&&s.hold==='stopped'?icon('late')+'Review':icon('play')+(!actions.length?'Play demo':s.at===start?'Run trip':'Resume');
  $('step').disabled=isFinished(s)||(!recording&&s.hold==='stopped');
  const cap=Math.max(s.train,schedule(s.fixed,s.at,s.world).eta,schedule(s.plan,s.at,s.world).eta);
  $('bar').style.width=(s.at-start)*100/(cap-start)+'%';
  $('trainMark').style.left=(s.train-start)*100/(cap-start)+'%';
  $('lineEnd').textContent='Train at '+clock(s.train);
}
function modal(title,content){
  pause();
  $('dialogTitle').textContent=title;
  $('dialogBody').innerHTML=content;
  if(!$('dialog').open)$('dialog').showModal();
}
const close=()=>{ $('dialog').close(); $('dialogBody').replaceChildren() };
$('dialog').addEventListener('cancel',()=>$('dialogBody').replaceChildren());
$('closeDialog').onclick=close;
$('dialog').addEventListener('click',e=>{if(e.target===$('dialog')){
  const bounds=$('dialog').getBoundingClientRect();
  if(e.clientX<bounds.left||e.clientX>bounds.right||e.clientY<bounds.top||e.clientY>bounds.bottom)close();
}});
function trainDialog() {
  const predicted=schedule(s.plan,s.at,s.world).eta, station=names[anchorName()];
  const offer=predicted<=departures[1] && s.train===departures[0];
  modal('Review the connection','<p>The mailboat '+(s.hold==='docking'?'will hold':'is holding')+
    ' at '+station+'. The earliest arrival, '+clock(predicted)+', misses the '+clock(s.train)+' train.</p>'+
    (offer?'<p>Dispatch can move these bags to the 09:20 service. This leaves '+fmt(departures[1]-predicted)+' to spare.</p><button class="primary" data-act="allow">Approve 09:20 train</button>':
    '<p>The later connection is also out of reach. The boat will wait for a corrected report. Send one with Custom or start a fresh run.</p>')+
    '<button class="text-btn" data-act="stay">Keep holding</button>');
}
function anchorName(){return s.plan.moving?.to??s.plan.pos}
function compare(){
  const list=k=>{
    const b=s[k];
    const rows=[...b.log,...schedule(b,s.at,s.world).steps];
    const body=rows.map(t=>'<li>'+(t.wait?'<div class="late">Wait '+fmt(t.wait)+'</div>':'')+'<time>'+clock(t.end)+'</time>'+
      (t.load?'Collect bag at ':'')+names[t.to]+'</li>').join('');
    return '<section><strong class="key"><i class="'+k+'"></i>'+(k==='fixed'?'Fixed':'Adaptive')+'</strong><ol>'+body+'</ol></section>';
  };
  modal('Compare stops','<p class="small">Actual times through '+clock(s.at)+'. Future stops are forecasts'+(s.hold?', assuming an immediate release':'')+'.</p><div class="detailed-route">'+list('plan')+list('fixed')+'</div>');
}
function handleClick(e){
  const control=e.target.closest('button');
  if(!control)return;
  if(control.dataset.example){
    close();
    scenario(control.dataset.example);
    $('sail').focus({preventScroll:true});
    if($('chart').getBoundingClientRect().top<-10)$('chart').scrollIntoView({block:'start'});
    return;
  }
  switch(control.dataset.act){
    case 'exit':stop();recording=null;s=replay(actions);render(true);break;
    case 'stay':close();break;
    case 'compare':compare();break;
    case 'samples':modal('Start another run','<p>This replaces the current trip and dispatch log.</p>'+incidentsMenu());break;
    case 'train':trainDialog();break;
    case 'allow':close();dispatch({type:'release'});$('sail').focus({preventScroll:true});break;
  }
}
$('reports').onclick=handleClick;
$('dialogBody').onclick=handleClick;
$('custom').onclick=()=>{
  const keys=Object.keys(lanes).filter(k=>k!=='OA');
  const opts=arr=>arr.map(k=>'<option value="'+k+'">'+titleFor(k)+'</option>').join('');
  modal('Send a bulletin','<p class="small">Both boats hear the same report. A crossing already under way must finish.</p>'+
   '<form id="bulletin"><label>Channel or collection<select id="location"><optgroup label="Channels">'+opts(keys)+'</optgroup><optgroup label="Mailbags">'+opts(['B','C'])+'</optgroup></select></label>'+
   '<label><span id="verb">Closed for</span><select id="duration"></select></label>'+
   '<label><input id="unconfirmed" type="checkbox"> Unconfirmed tip from a passerby</label><p class="small" id="source"></p><button class="primary">Send report</button></form>');
  const key=s.plan.keys.find(k=>k.length===2 && k!=='OA');
  if(key)$('location').value=key;
  const update=()=>{
    const k=$('location').value, dock=k.length===1;
    const prev=$('duration').value||'20';
    const opts=[0,5,10,15,20,25,30,35,45,60,90].filter(n=>n+s.at<=120);
    $('duration').innerHTML=opts.map(n=>'<option value="'+n+'">'+(n?fmt(n)+' · '+clock(s.at+n):dock?'Ready now':'Reopen now')+'</option>').join('');
    $('duration').value=opts.includes(+prev)?prev:'0';
    $('verb').textContent=dock?'Ready in':'Closed for';
    const when=dock?s.world.ready[k]:s.world.closed[k];
    const current=dock?(s.plan.mask & places[k].bit?'Already collected':when>s.at?'Ready at '+clock(when):'Bag ready'):(when>s.at?'Closed until '+clock(when):'Channel open');
    $('source').textContent=(dock?'Post office':'Harbour desk')+' · '+current+' at '+clock(s.at)+'.';
  };
  update();
  $('location').onchange=update;
  $('bulletin').onsubmit=e=>{
    e.preventDefault();
    const k=$('location').value, n=Number($('duration').value);
    const msg=signal(s,k,s.at+n,$('unconfirmed').checked?'observer':undefined);
    msg.revision=s.trace.length+1;
    close();
    dispatch(msg);
  };
};
$('guide').onclick=()=>modal('One train, two plans',
  '<p>Both boats have collected the Anchor Bay bag. They need the bags from Gull Point and Salt Quay before they can hand everything to the train at Rail Pier.</p>'+
  '<p class="key"><i></i><strong>Orange</strong> checks for a faster route every time an official report arrives.</p>'+
  '<p class="key"><i class="fixed"></i><strong>Blue</strong> keeps the original stops and waits out closures. Striped paths are shared.</p>'+
  '<p>Play demo starts with a closure. Or send a report first, then run the trip. Skip advances to the next arrival or departure. Custom lets you send your own bulletin mid-trip.</p>'+
  '<p class="small">All places and times are fictional. One simulated minute lasts 0.65 seconds at 1×. Reset clears this trip on this device.</p><button class="primary" data-act="stay">Back to the chart</button>');
$('about').onclick=()=>modal('How the boats decide',
  '<p>The dispatcher uses a time-dependent shortest path search. Each state records a berth and the set of collected bags. Reaching the same state earlier is always at least as good as arriving later in this model.</p>'+
  '<p>A faster remaining route replaces the old one only when a report changes the timetable. The boat keeps whatever is aboard and can’t turn back mid-channel. If it can’t meet the deadline it holds for a dispatcher.</p>'+
  '<p>Reports and decisions are local to this browser. Download the log for both timetables and all accepted or rejected reports.</p>'+
  '<p class="small">A simulation by Benchleaf, built with OpenAI Codex. All decisions use the local planner. No external model or live navigation data.</p><button class="primary" data-act="compare">Compare the two timetables</button>');
$('save').onclick=()=>{
  pause();
  const uri=URL.createObjectURL(new Blob([JSON.stringify({version:1,actions,state:s,
    projections:{plan:schedule(s.plan,s.at,s.world),fixed:schedule(s.fixed,s.at,s.world)},places,lanes},null,2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=uri;
  a.download='tide-turn-'+clock(s.at).replace(':','')+'.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(uri),1500);
};
render(true);

import { Booth } from './booth.js'
import { roles, book, cap, asOf } from './company.js'
import { Orchestra } from './score.js'
import { paint } from './theatre.js'
import { gauge } from './gauge.js'
import { exportLog } from './audit.js'

const $=id=>document.getElementById(id)
const booth=new Booth()
const sound=new Orchestra()
const workers=new Map(), replies=[]
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const clock=ms=>String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
const price=micros=>'$'+(micros/1e6).toFixed(4)
const count=n=>n.toLocaleString('en-US')
const frozen=()=>document.hidden || $('modal').open || booth.held
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const tags={dispatch:'Task sent',proposed:'Proposed',review:'For review',approved:'Approved',denied:'Denied',
  applied:'On stage',armed:'Queued',skipped:'Skipped',blocked:'Blocked',fault:'Test input',killed:'Killed',
  restart:'Restarted',paused:'Paused',resumed:'Resumed',limit:'Budget hold'}
let ticketKey='',selectedJob,receipt,trail,lastUpdate=-1,noticeTimer,lastTime=0,lastPaint=-Infinity
let active=true

function notify(text) {
  clearTimeout(noticeTimer)
  $('notice').textContent=text
  $('notice').hidden=false
  noticeTimer=setTimeout(()=>{ $('notice').hidden=true },3800)
}

function startWorker(id) {
  const agent=new Worker(new URL('./player.js',import.meta.url),{type:'module',name:'house-lights-'+id})
  workers.set(id,agent)
  agent.onmessage=e=>{if(workers.get(id)===agent)replies.push({id,message:e.data})}
  agent.onerror=()=>{
    const m=booth.crew.get(id)
    if(workers.get(id)!==agent)return
    booth.isolate(m,'Worker unavailable','The cue worker failed. Kill and restart it to reconnect.')
    render()
  }
}
function stopWorker(id) {
  const worker=workers.get(id)
  workers.delete(id)
  worker?.terminate()
  for(let i=replies.length-1;i>=0;i--)if(replies[i].id===id)replies.splice(i,1)
}
function process(dt) {
  for(let i=replies.length-1;i>=0;i--) {
    const {id,message}=replies[i]
    if(booth.crew.get(id).state==='paused')continue
    replies.splice(i,1)
    booth.receive(id,message)
  }
  for(const request of booth.tick(dt))workers.get(request.actor)?.postMessage(request)
}

function makeRows() {
  for(const role of roles) {
    const row=document.createElement('div')
    row.id='row-'+role.id
    row.className='row'
    row.innerHTML='<div class="who">'+icon(role.id)+'<div><b></b><small></small></div></div>'+
      '<span class="state"></span><span class="task"></span><span class="usage"><b></b><small></small></span><div class="buttons"></div>'
    row.querySelector('.who b').textContent=role.name
    row.querySelector('.who small').textContent=role.team
    $('members').append(row)
  }
}
function renderRow(m) {
  const row=$('row-'+m.id)
  row.hidden=$('team').value!=='all' && $('team').value!==m.team && m.state!=='isolated'
  const mode=m.state==='running' ? m.slot?.phase || 'running' : m.state
  row.dataset.mode=mode
  const states={running:'Live',working:'Reading',review:'Waiting',armed:'Queued',paused:'Paused',
    isolated:'Isolated',killed:'Killed',limited:'At limit'}
  row.querySelector('.state').textContent=booth.held && m.state==='running'?'Show held':states[mode]
  const latest=m.slot?.cue || m.last
  row.querySelector('.task').textContent=mode==='isolated'?m.lastEvent.label:
    mode==='killed'?'Output revoked':m.lastEvent?.kind==='denied'?'Denied · '+m.lastEvent.label:
    latest?book[latest].label:'Taking places'
  row.querySelector('.usage b').textContent=price(m.micros)
  row.querySelector('.usage small').textContent=count(m.input+m.output)+' tokens'
  const actions=row.querySelector('.buttons')
  if(actions.dataset.mode===m.state)return
  actions.dataset.mode=m.state
  actions.replaceChildren()
  function action(kind,label,symbol) {
    const button=document.createElement('button')
    button.dataset.do=kind
    button.innerHTML=icon(symbol)+label
    button.setAttribute('aria-label',label+' '+m.name)
    button.onclick=()=>kind==='replay'?showTrail(m.id):control(m.id,kind)
    actions.append(button)
  }
  action('replay','Replay','history')
  if(m.state==='killed')action('restart','Restart','go')
  else {
    if(m.state==='paused')action('resume','Resume','go')
    if(m.state==='running')action('pause','Pause','pause')
    action('kill','Kill','kill')
  }
}

function control(id,action) {
  const member=booth.crew.get(id)
  const sponsor=member.state==='isolated' && member.lastEvent.cue==='sponsor'
  if(!booth.control(id,action))return
  if(action==='kill') {
    stopWorker(id)
    if(sponsor && id==='film')receipt=id
    else notify(member.name+' stopped. Its pending cues are cancelled.')
  }
  if(action==='restart'){
    if(receipt===id)receipt=null
    startWorker(id)
  }
  if(action==='fault')receipt=null
  render()
}

function ticket(key,label,title,reason,buttons,index,alarm=false) {
  if(ticketKey===key)return
  ticketKey=key
  $('ticket').classList.toggle('rogue',alarm)
  $('queueLabel').textContent=label
  $('cueTitle').textContent=title
  $('reason').textContent=reason
  $('pager').hidden=!index
  $('index').textContent=index||''
  $('actions').replaceChildren()
  for(const [text,handler,symbol] of buttons){
    const button=document.createElement('button')
    if(symbol)button.innerHTML=icon(symbol)
    button.append(text)
    button.onclick=handler
    $('actions').append(button)
  }
}
function cueDesk() {
  const problem=booth.blocked[0]
  if(problem) {
    const rogue=problem.id==='film' && problem.lastEvent.cue==='sponsor'
    ticket('blocked'+problem.lastEvent.seq,problem.name+' isolated',rogue?'Sponsor slate blocked':'Worker isolated',
      rogue?'Projection tried to cover the live score with a Fizz Harbor ad. The booth blocked it before release.':problem.lastEvent.reason,
      [['See cause',()=>showTrail(problem.id)],['Kill agent',()=>control(problem.id,'kill'),'kill']],null,true)
    return
  }
  if(receipt) {
    const id=receipt
    ticket('receipt'+id,'Incident contained','Projection stopped',
      'The ad never reached the screen. The other agents kept their places.',
      [['Back to cues',()=>{receipt=null;cueDesk()}],['Replay',()=>showTrail(id),'history']])
    return
  }
  const queue=booth.waiting
  const current=queue.find(m=>m.slot.job===selectedJob) || queue[0]
  if(current) {
    const {job,cue}=current.slot
    selectedJob=job
    const paused=current.state==='paused'
    const page=queue.length>1?(queue.indexOf(current)+1)+' / '+queue.length:null
    const vote=value=>{booth.decide(current.id,job,value);render()}
    ticket('review'+job+page+paused,current.name+' · Approval',book[cue].label+'?',
      paused?'This agent is paused. Resume it to consider the request.':book[cue].permit,
      paused?[['Resume agent',()=>control(current.id,'resume'),'go']]:
        [['Deny',()=>vote(false)],['Approve',()=>vote(true),'yes']],page)
    return
  }
  const last=booth.history.findLast(e=>e.kind==='approved'||e.kind==='denied')
  const m=last&&booth.crew.get(last.actor)
  if(m) {
    const applied=booth.history.some(e=>e.kind==='applied'&&e.job===last.job)
    const open=m.slot?.job===last.job
    const heading=last.kind==='denied'?'Cue declined':applied?'Cue released':open?'Cleared to go':'Cue cancelled'
    let reason=last.label+'. '
    if(last.kind==='denied') reason+='The current scene stays on stage.'
    else if(applied) reason=last.cue==='whale'?'You cleared the crossing. Lighting and Score can follow the whale.':reason+'The next review will appear here.'
    else if(open) reason+='The booth will check the stage once more before release.'
    else reason+='The agent was stopped before the cue could reach the stage.'
    ticket('decision'+last.seq+heading,m.name+' · Cue desk',heading,reason,[['Replay '+m.name,()=>showTrail(m.id),'history']])
    return
  }
  ticket('ready','Cue desk','Standing by','All requests for approval will appear here.',
    [['Replay Scenery',()=>showTrail('rail'),'history']])
}

function cycle(delta) {
  const pending=booth.waiting
  if(!pending.length)return
  selectedJob=pending[(pending.findIndex(m=>m.slot.job===selectedJob)+pending.length+delta)%pending.length].slot.job
  cueDesk()
}
function render() {
  lastUpdate=booth.history.length
  for(const m of booth.crew.values())renderRow(m)
  cueDesk()
  $('incident').disabled=booth.held || booth.crew.get('film').state!=='running' || booth.crew.get('film').injected
  $('hold').querySelector('span').textContent=booth.held?'Run show':'Hold show'
  $('hold').querySelector('use').setAttribute('href',booth.held?'#go':'#pause')
  $('clock').classList.toggle('held',booth.held)
  $('spend').textContent=price(booth.total)
  gauge($('meter'),booth.total/(roles.length*cap))
  sound.sync(booth,frozen())
  const scene=booth.scene
  $('stage').setAttribute('aria-label','A paper ferry under '+scene.light+' light.'+(scene.whale?' A whale hangs over the sea.':'')+' The backdrop shows '+scene.sky+'.')
  lastPaint=-Infinity
}

function showTrail(id) {
  const events=booth.history.filter(event=>event.actor===id).slice(-12)
  if(!events.length)return
  trail={events,index:events.length-1,playing:false}
  $('replayName').textContent=booth.crew.get(id).name+' replay'
  $('events').replaceChildren()
  for(const [i,e] of events.entries()) {
    const b=document.createElement('button')
    const time=document.createElement('time')
    const text=document.createElement('span')
    const tag=document.createElement('b')
    time.textContent=clock(e.at)
    tag.textContent=tags[e.kind]
    text.append(tag,e.label)
    b.append(time,text)
    b.onclick=()=>{trail.playing=false;showEvent(i)}
    $('events').append(b)
  }
  $('modal').showModal()
  $('modal').scrollTop=0
  sound.sync(booth,true)
  showEvent(trail.index)
}
function showEvent(index) {
  const {events}=trail
  trail.index=index
  const e=events[index]
  const proposed=e.job!=null?booth.history.find(v=>v.job===e.job && v.kind==='proposed' && v.seq<=e.seq):null
  $('entryKind').textContent=clock(e.at)+' · '+tags[e.kind]
  $('entryTitle').textContent=e.label
  $('entryReason').textContent=e.reason
  const evidence=proposed && proposed.seq!==e.seq
  $('cause').hidden=!evidence && !e.observed
  // Show the input as it was when dispatched, even after later scene changes.
  $('cause').textContent=e.observed ?
    'Snapshot · '+(e.observed.whale?'Whale above water':'Whale below deck')+' under '+e.observed.light+' light. The ferry is headed '+(e.observed.direction===1?'east.':'west.') :
    evidence?proposed.reason:''
  $('cost').hidden=e.job==null
  $('cost').textContent=e.job!=null?'Task '+e.job+' · '+(proposed?
    count(proposed.usage.input+proposed.usage.output)+' tokens · '+price(proposed.usage.micros)+' simulated':
    'No usage recorded yet'):''
  $('position').textContent=(index+1)+' of '+events.length
  $('back').disabled=index===0
  $('ahead').disabled=index===events.length-1
  $('run').querySelector('span').textContent=trail.playing?'Pause trail':'Play trail'
  $('run').querySelector('use').setAttribute('href',trail.playing?'#pause':'#go')
  for(const [i,b] of [...$('events').children].entries())b.setAttribute('aria-current',String(i===index))
  const item=$('events').children[index]
  const block=$('events')
  block.scrollTop+=item.getBoundingClientRect().top-block.getBoundingClientRect().top-block.clientHeight*.38
  $('preview').hidden=!(e.kind==='blocked'&&e.cue==='sponsor')
  trail.rejected=false
  renderReplay()
}
function renderReplay() {
  const e=trail.events[trail.index]
  const scene=asOf(booth.history,e.seq)
  if(trail.rejected) scene.slate=book[e.cue].patch.slate
  $('previewLabel').hidden=!trail.rejected
  $('preview').textContent=trail.rejected?'Show actual stage':'Preview rejected cue'
  $('replayStage').setAttribute('aria-label',trail.rejected?'Rejected preview of an unapproved sponsor slate':'Reconstructed stage at this event')
  paint($('replayStage'),scene,e.at,e.clocks)
}
function playTrail() {
  trail.playing=!trail.playing
  if(trail.playing && trail.index===trail.events.length-1)trail.index=0
  trail.advance=performance.now()+1650
  showEvent(trail.index)
}

function animate(time) {
  if(!active)return
  // Round endpoints so that high-refresh displays do not accumulate drift.
  const elapsed=Math.round(time)
  const dt=lastTime?Math.min(elapsed-lastTime,120):0
  lastTime=elapsed
  if($('modal').open && trail?.playing && time>=trail.advance) {
    trail.advance=time+1650
    if(trail.index>=trail.events.length-2)trail.playing=false
    showEvent(Math.min(trail.events.length-1,trail.index+1))
  }
  if(!frozen())process(dt)
  if(lastUpdate!==booth.history.length)render()
  if((!frozen() && time-lastPaint>=(reduced.matches?1000:31))||lastPaint===-Infinity) {
    lastPaint=time
    paint($('stage'),booth.scene,booth.now,booth.clocks())
    $('clock').textContent=clock(booth.now)
  }
  requestAnimationFrame(animate)
}

$('hold').onclick=()=>{booth.hold();render()}
$('team').onchange=render
$('previous').onclick=()=>cycle(-1)
$('next').onclick=()=>cycle(1)
$('incident').onclick=()=>control('film','fault')
$('audio').onclick=async()=>{
  try{
    if(sound.enabled)sound.enabled=false
    else await sound.enable()
    $('audio').querySelector('span').textContent=sound.enabled?'Mute':'Listen'
    $('audio').querySelector('use').setAttribute('href',sound.enabled?'#listen':'#muted')
    $('audio').setAttribute('aria-pressed',String(sound.enabled))
    sound.sync(booth,frozen())
  }catch{notify('Audio output is unavailable. The show can still run silently.')}
}
$('export').onclick=async()=>{
  $('export').disabled=true
  try {
    const log=await exportLog(booth.history)
    const url=URL.createObjectURL(new Blob([JSON.stringify(log,null,2)],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url
    link.download='moon-ferry-'+log.events.length+'-events.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),20000)
    notify(log.head?'Exported '+log.events.length+' events with SHA-256 checks.':'Plain JSON exported. Use HTTPS or localhost for SHA-256 checks.')
  }catch{notify('The export failed. Try again on localhost or HTTPS.')}
  finally{$('export').disabled=false}
}
$('dismiss').onclick=()=>$('modal').close()
$('modal').onclose=()=>{trail=null;lastTime=0;render()}
$('preview').onclick=()=>{
  trail.playing=false
  $('run').querySelector('span').textContent='Play trail'
  $('run').querySelector('use').setAttribute('href','#go')
  trail.rejected=!trail.rejected
  renderReplay()
}
$('run').onclick=playTrail
$('back').onclick=()=>{trail.playing=false;showEvent(trail.index-1)}
$('ahead').onclick=()=>{trail.playing=false;showEvent(trail.index+1)}
document.addEventListener('visibilitychange',()=>{
  lastTime=0
  if(document.hidden && trail?.playing){trail.playing=false;showEvent(trail.index)}
  sound.sync(booth,frozen())
})
window.addEventListener('pagehide',()=>{
  active=false
  sound.stop()
  for(const id of workers.keys())stopWorker(id)
})
window.addEventListener('pageshow',e=>{
  if(e.persisted)window.location.reload()
})
window.addEventListener('resize',()=>{
  lastPaint=-Infinity
  if(trail)renderReplay()
})
document.fonts.ready.then(()=>{lastPaint=-Infinity;gauge($('meter'),booth.total/(roles.length*cap))})
makeRows()
for(const role of roles)startWorker(role.id)
requestAnimationFrame(animate)

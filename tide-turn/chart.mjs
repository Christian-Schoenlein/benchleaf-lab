import {places, names, lanes, clock, schedule, count, isFinished} from './voyage.mjs';

const $ = id => document.getElementById(id);
const ink = '#123d44', fixed='#264974', change='#dc4618';
const coords = {OA:[126,223], AB:[333,277], AC:[348,308], AK:[173,142],
  KB:[420,113], AL:[246,422], LC:[446,517], BC:[532,310], BF:[664,130],
  CF:[721,355], CD:[644,446], DF:[777,352]};
const labels = {
  O:[74,256], A:[191,342], K:[296,67], B:[495,127], C:[535,464], F:[831,224],
  L:[274,522],D:[744,492]
};
const point = id => places[id];
const path = key => {
  const {x,y}=point(key[0]),end=point(key[1]);
  return 'M'+x+' '+y+'Q'+coords[key].join(' ')+' '+end.x+' '+end.y;
};
function arc(key, r, reverse=false) {
  const a=point(key[0]),b=point(key[1]),[cx,cy]=coords[key];
  const t=reverse ? 1-r : r, v=1-t;
  const x=v*v*a.x+2*v*t*cx+t*t*b.x, y=v*v*a.y+2*v*t*cy+t*t*b.y;
  const angle=Math.atan2(v*(cy-a.y)+t*(b.y-cy),v*(cx-a.x)+t*(b.x-cx));
  return {x,y,angle:angle*180/Math.PI + (reverse ? 180 : 0)};
}
const line = (k,width,stroke,extra='') =>
  '<path d="'+path(k)+'" fill="none" stroke="'+stroke+'" stroke-width="'+width+'" '+extra+'/>';
const pass = b => b.filter(t=>!t.load).map(t=>t.key);
const label = (id,x,y,minor) => '<text x="'+x+'" y="'+y+'" class="'+(minor?'minor':'')+'">'+names[id]+'</text>';
const circle=(x,y,r,c,a='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" '+a+'/>';
const edge=(c,z=2)=>'stroke="'+c+'" stroke-width="'+z+'"';
const trans=(x,y)=>'translate('+x.toFixed(2)+' '+y.toFixed(2)+')';
function tag([id,loc],mask){
  const {x,y,bit}=loc, [tx,ty]=labels[id];
  const buoy=!bit && id!=='F' && id!=='O';
  let icon;
  if (buoy) {
    icon='<path d="M-9 4 H9L6 10H-6Z M-4 3L0-10 4 3Z" fill="#ffd47e" stroke="'+ink+'" stroke-width="2.4"/>';
  } else {
    icon=circle(0,0,13,'#fffdf1',edge(ink,3));
    if((mask&bit) || id==='O') icon+='<path d="m-6 0 4 5 8-10" fill="none" stroke="'+ink+'" stroke-width="3"/>';
    else if (id==='F') icon+='<path d="M-5 7V-7H6L4-3 6 1H-5" fill="#c33d15" stroke="#92391a" stroke-width="1.5"/>';
    else icon+='<path d="M-8-5h16V5H-8ZM-8-5L0 1 8-5" stroke="'+ink+'" stroke-width="2" fill="#f3d288"/>';
  }
  return '<g transform="'+trans(x,y)+'">'+icon+'</g>'+label(id,tx,ty,buoy||id==='O');
}
function closure(key,until){
  const t = key==='AB'?.45:key==='AK'?.62:key==='KB'?.50:.5;
  const {x,y}=arc(key,t);
  const title=clock(until);
  return line(key,5,'#a2381d','stroke-dasharray="1 9" opacity=".8"')+
    '<g class="label-float" transform="'+trans(x,y)+'">'+
    circle(0,0,14,'#ac361b',edge('#fff8e4',3))+
    '<path d="m-5-5 10 10M5-5-5 5" stroke="#fffae9" stroke-width="3"/>'+
    '<rect x="-38" y="18" width="76" height="30" fill="#943217" rx="6"/><text class="notice" x="0" y="39">'+title+'</text></g>';
}
function delayed(id,until){
  const {x,y}=point(id);
  const off=id==='C'?52:-48;
  return '<g transform="'+trans(x+off,y+20)+'" class="label-float"><rect x="-37" y="-15" width="74" height="30" fill="#754516" rx="7"/>'+
    '<text class="notice" x="0" y="6">'+clock(until)+'</text></g>';
}
let previous='',lastLabels='',lastNotices='';
export function draw(s,playing){
  const fixedSteps=schedule(s.fixed,s.at,s.world).steps;
  const liveSteps=schedule(s.plan,s.at,s.world).steps;
  const amber=pass(liveSteps),blue=pass(fixedSteps),past=pass(s.plan.log);
  const group=(arr,fn)=>[...new Set(arr)].map(fn).join('');
  const sea=Object.keys(lanes);
  const d=group(sea,k=>line(k,2,'#326c74','stroke-dasharray="2 7" opacity=".68"'))+
    group(pass(s.fixed.log), k=>line(k,3,fixed,'opacity=".74" stroke-dasharray="5 7"'))+
    group(past,k=>line(k,4,'#af4d29','stroke-dasharray="1 7"'))+
    group([...amber,...blue],k=>line(k,10,'#fffce9','opacity=".94"'))+
    group(blue,k=>line(k,6,fixed,'stroke-dasharray="10 10"'))+
    group(amber,k=>line(k,5.3,change))+
    group(amber.filter(k=>blue.includes(k)),k=>line(k,4.7,fixed,'stroke-dasharray="10 13"'))+
    group(amber,k=>line(k,2.4,'#fff1c8','stroke-dasharray="1 27" '+(playing?'class="live"':'')));
  if(d!==previous){$('paths').innerHTML=d;previous=d}
  const all=Object.entries(places).map(pair=>tag(pair,s.plan.mask)).join('');
  if(all!==lastLabels){$('tags').innerHTML=all;lastLabels=all}
  const activeClosures=Object.entries(s.world.closed).filter(([,n])=>n>s.at);
  const reports=activeClosures.map(([k,n])=>closure(k,n)).join('')+
    Object.entries(s.world.ready).filter(([id,n])=>n>s.at && !(s.plan.mask & places[id].bit)).map(([id,n])=>delayed(id,n)).join('');
  if(reports!==lastNotices){$('dangers').innerHTML=reports;lastNotices=reports}
  $('at').textContent=clock(s.at);
  $('bags').textContent=count(s.plan.mask)+' of 3 aboard';
  const flag=$('flag');
  flag.className='';
  flag.hidden=false;
  if(s.hold)flag.textContent=s.hold==='docking'?'Hold at next berth':'Waiting for dispatch';
  else if(isFinished(s)){flag.textContent='Both trips complete';flag.className='ok'}
  else if(s.plan.arrived!==null){flag.textContent='Orange boat delivered';flag.className='ok'}
  else flag.hidden=true;
  const loc=b=>b.moving&&!b.moving.load?'en route to '+names[b.moving.to]:'at '+names[b.pos];
  $('chart').setAttribute('aria-label','Harbour at '+clock(s.at)+'. Orange boat '+loc(s.plan)+'. Blue boat '+loc(s.fixed)+'. '+
    activeClosures.map(([k,t])=>lanes[k][0]+' closed until '+clock(t)+'.').join(' '));
  position(s);
}
function locate(b,at,upcoming) {
  const t=b.moving??(upcoming?.begin<at ? upcoming : null);
  if(t && !t.load) return {...arc(t.key,Math.min(1,(at-t.begin)/(t.end-t.begin)),t.from!==t.key[0]),moves:true};
  const next=b.keys.find(k=>k.length===2);
  const angle=next?arc(next,0,next[0]!==b.pos).angle:-18;
  return {...point(b.pos),angle};
}
let sprites;
export function position(s,fraction=0){
  if(!sprites) {
    $('boats').innerHTML=[fixed,change].map(c=>'<g color="'+c+'"><use href="#wake"/><use href="#ship"/></g>').join('');
    sprites=[...$('boats').children];
  }
  const pts=[s.fixed,s.plan].map(b=>{
    const lead=fraction>0 && !b.moving && b.arrived===null && !(b===s.plan && s.hold==='stopped')
      ? schedule(b,s.at,s.world).steps[0] : null;
    return locate(b,s.at+fraction,lead);
  });
  const dist=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
  const sep=Math.max(0,Math.min(1,(58-dist)/32));
  const theta=(pts[1].angle+90)*Math.PI/180;
  pts.forEach(({x,y,angle,moves},i)=>{
    const offset=(i?1:-1)*19*sep;
    const boat=sprites[i];
    boat.setAttribute('transform',trans(x+offset*Math.cos(theta),y+offset*Math.sin(theta))+' rotate('+angle.toFixed(2)+')');
    boat.firstElementChild.setAttribute('opacity',moves?'1':'0');
  });
}

// The model stage is 1120 by 480 units. Painted flats are cached at 1.5x.
// Every moving part is a function of show time so a cue is also a replay key.
const W=1120, H=480, tau=Math.PI*2
const sin=Math.sin, cos=Math.cos
const clamp=x=>Math.max(0,Math.min(1,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
let c
function dice(seed) {
  return () => (seed=(1664525*seed+1013904223)>>>0)/4294967296
}
function flat(paint,w=W,h=H,scale=1.5) {
  const prior=c, board=document.createElement('canvas')
  board.width=w*scale
  board.height=h*scale
  c=board.getContext('2d')
  c.scale(scale,scale)
  paint()
  c=prior
  return board
}
function stops(g,row) {
  row.forEach((v,i)=>g.addColorStop(i/(row.length-1),v))
  return g
}
const gradient=(x,y,u,v,...colors)=>stops(c.createLinearGradient(x,y,u,v),colors)
function glow(x,y,r,center,edge='#00000000') {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,center)
  g.addColorStop(1,edge)
  rect(x-r,y-r,2*r,2*r,g)
}
function rect(x,y,w,h,fill) {
  c.fillStyle=fill
  c.fillRect(x,y,w,h)
}
function path(d,fill,stroke,width=1) {
  const p=typeof d==='string'?new Path2D(d):d
  if(fill) { c.fillStyle=fill; c.fill(p) }
  if(stroke) { c.lineWidth=width; c.strokeStyle=stroke; c.stroke(p) }
}
function dot(x,y,r,color) {
  c.fillStyle=color
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.fill()
}
function oval(x,y,rx,ry,color) {
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,tau)
  c.fill()
}
function star(x,y,r,color) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  path('M0 -1.6 Q.1 -.13 1 0Q.1 .13 0 1.6Q-.1 .13 -1 0Q-.1 -.13 0 -1.6',color)
  c.restore()
}

function sky() {
  const random=dice(14)
  rect(0,0,W,H,gradient(0,0,0,350,'#12132e','#26215a','#484181','#cf7079','#ffb76a'))
  glow(560,330,430,'#f8bc6d34')
  for(let i=0;i<320;i++) {
    const x=random()*W, y=random()*235, r=.35+random()*1.32
    dot(x,y,r,'#fff2c199')
    if(i%16===0) star(x,y,r*3.1,'#ffecad')
  }
  for(let i=0;i<11;i++) {
    const x=random()*1020, y=225+random()*102
    oval(x,y,48+random()*222,.6+random()*2,'#fcc18531')
  }
  // Hanging moon, built from a hoisted disc of painted wood.
  const x=568,y=159
  glow(x,y,209,'#fff01a38')
  glow(x,y,116,'#ffcc6d72')
  rect(x-.8,0,1.6,100,'#e0c29fbb')
  dot(x+3,y+6,76,'#41214888')
  dot(x,y,76,gradient(530,91,607,229,'#fff8cd','#ffe099','#ffad4f'))
  c.save()
  c.beginPath();c.arc(x,y,75,0,tau);c.clip()
  for(let i=0;i<60;i++) {
    const a=380+random()*320, b=100+random()*155
    oval(a,b,13+random()*53,random()*2.9,'#ffefad64')
  }
  for(let i=0;i<450;i++) {
    const a=x-75+random()*150, b=y-75+random()*150
    dot(a,b,random()*1.4,'#fffae585')
  }
  c.restore()
  c.beginPath();c.arc(x,y,75,0,tau);c.strokeStyle='#ffedb4';c.lineWidth=2;c.stroke()
  for(let i=0;i<28;i++) {
    const angle=i*tau/28
    c.save();c.translate(x,y);c.rotate(angle)
    path('M83 0H'+(i%2===0?94:87),null,'#ffe7ab67',1)
    c.restore()
  }
}
function pine(x,y,h,tone) {
  c.save();c.translate(x,y);c.scale(h/100,h/100)
  path('M-3 0L-3 -14L-28 -10L-12 -39L-22 -35L-8 -61L-14 -59L0 -100L15 -58L8 -61L23 -33L11 -39L29 -10L3 -14L3 0Z',tone)
  c.restore()
}
function hills() {
  const random=dice(827)
  const ridges=[
    ['#73517d', 'M0 192L94 219L177 191L239 245L319 218L381 260L429 242L544 302L618 262L653 271L748 207L777 223L860 176L1004 257L1120 190V397H0Z'],
    ['#4c4272','M0 225L174 210L239 262L295 257L356 275L412 263L467 292L528 318L574 298L641 317L705 254L755 252L798 219L873 247L963 229L1017 214L1120 230V390H0Z'],
    ['#303666','M0 199Q148 166 232 243L292 277L338 264L409 308L508 328L588 340L711 306L759 275L805 289L900 242L981 240L1080 176L1120 190V369H0Z']
  ]
  for (const [color,d] of ridges) {
    c.save();c.translate(2,5);path(d,'#23194555');c.restore()
    path(d,color,'#f1a18c58',1.3)
  }
  path('M748 207L704 250L746 226L748 235L757 226L777 224Z M322 219L292 237L316 232L320 237L327 232L348 238Z M860 176L816 211L853 191L856 202L868 190L908 204Z','#d08b906e')
  path('M0 228Q152 198 220 260L335 308Q400 304 479 348L1120 351V390H0Z','#242753')
  for(let i=0;i<85;i++) {
    const x=46+random()*415, y=222+x*.286
    pine(x,y,15+random()*(450-x)*.16,'#242753')
  }
  // A waterfront village of small cutouts.
  for(let i=0;i<25;i++){
    const x=120+random()*245,y=274+(x-130)*.22+random()*26
    const w=10+random()*24,h=9+random()*10
    rect(x,y,w,h,'#372e54')
    path('M'+(x-3)+' '+y+'l'+w*.5+' -10h7l'+w*.5+' 10Z','#9a4f5c')
    rect(x+3,y+3,4,5,'#ffce72')
    if(w>18)rect(x+11,y+3,4,5,'#ffe5a0')
  }
  path('M0 310Q156 268 250 319L346 336L390 358H0Z','#191e44')
  for(let i=0;i<30;i++) {
    const x=random()*220
    pine(x,300+random()*27,30+random()*65,'#191e44')
  }
}
function beacon() {
  const rng=dice(91)
  path('M725 354L770 323L801 321L831 280L914 273L940 294L1000 223L1056 206L1120 211V378Z','#1b2146')
  path('M754 348L809 321L853 297L822 344Z M830 283L913 277L929 301L892 292L856 299Z M942 299L1014 234L999 263Z','#53416a')
  for(let i=0;i<24;i++) {
    const x=930+rng()*130
    pine(x,318-(x-930)*.43,36+rng()*64,'#141a38')
  }
  c.save();c.translate(871,285)
  path('M-27 4L-13 -104H14L29 4Z',gradient(-28,0,28,0,'#fff1c8','#f6cb93','#cf9173','#975572'),'#271f48',2)
  path('M-17 -77H18L21 -56H-20Z M-24 -30H24L27 -8H-27Z',gradient(-23,0,23,0,'#eb7956','#c64b48','#82344d'))
  path('M-27 -106H26L16 -94H-15Z','#24204a')
  rect(-20,-134,40,28,'#292048')
  for(let i=-1;i<=1;i++)rect(i*12-5,-131,10,20,'#ffc469')
  path('M-27 -134L1 -153L28 -134Z','#6e3754','#241c39',2)
  path('M-27 -134L0 -153L-8 -134Z','#d86c54')
  rect(-1,-161,2,12,'#231838')
  dot(0,-162,3,'#ffcf83')
  rect(-28,-110,56,4,'#191a3e')
  path('M-28 -111V-118H28V-111M-22 -118V-111M22 -118V-111',null,'#282047',1.4)
  for(const yy of [-89,-49]) {
    rect(-6,yy,7,13,'#392346')
    rect(-5,yy+2,4,8,'#ffbe63')
  }
  path('M-5 0V-12C-5 -23 7 -23 7 -12V0Z','#241e42')
  glow(0,-120,48,'#ffe1839c')
  c.restore()
  for(let i=0;i<6;i++) {
    const x=923+i*17,y=290+rng()*22
    rect(x,y,23,22,'#202143')
    path('M'+(x-4)+' '+y+'l16 -12l16 12Z','#804459')
    rect(x+3,y+4,5,7,'#ffbd67')
    rect(x+12,y+4,5,7,'#ffe193')
  }
}
function curtain() {
  const braid=gradient(0,20,0,380,'#fbc673','#c47a3e','#ffe19d','#ab6934')
  for(let side=0;side<2;side++) {
    c.save();if(side){c.translate(W,0);c.scale(-1,1)}
    const shape='M0 0H219C182 123 119 173 56 251Q90 295 118 456H0Z'
    c.save();c.translate(16,6);path(shape,'#160d3666');c.restore()
    path(shape,gradient(0,0,182,0,'#241131','#451d4f','#812e63','#370f39'))
    c.save();c.clip(new Path2D(shape))
    for(let i=0;i<8;i++) {
      const t=i/7, x=t*217, y=t*56
      const d='M'+(x-35)+' -20 Q'+(x*.76)+' 142 '+(y-10)+' 251Q'+(t*94-18)+' 341 '+(t*127-20)+' 458H'+(t*127+10)+'Q'+(t*96+3)+' 331 '+(y+6)+' 251Q'+(x*.89)+' 139 '+(x+10)+' -20Z'
      path(d,i%2?'#5d204d':'#291334','#8b3960',1.5)
      const line='M'+(x-11)+' -20Q'+(x*.81)+' 143 '+(y-1)+' 251Q'+(t*98-8)+' 331 '+(t*127-7)+' 462'
      path(line,null,'#1b102c66',11)
      path(line,null,'#26112e91',5)
      c.save();c.translate(-8,0);path(line,null,'#d46c7c40',4);c.restore()
    }
    rect(0,0,220,460,gradient(0,0,208,0,'#0e071fb0','#36133811','#fc82732b'))
    c.restore()
    path('M219 -1Q172 169 56 251Q105 331 118 454',null,braid,3.8)
    path('M0 225Q25 252 63 243M0 229Q26 256 63 248M0 234Q27 261 63 253',null,braid,4)
    path('M62 248Q93 262 82 291M58 254Q73 275 62 303',null,braid,3)
    for(const [x,y] of [[81,290],[61,303]]) {
      c.save();c.translate(x,y)
      path('M-3 1L-7 24Q0 27 7 24L3 1Z',gradient(-7,0,7,0,'#a86438','#ffd896','#9d512d'))
      dot(0,-1,5,'#e7a859')
      c.restore()
    }
    c.restore()
  }
  // The deep swags sit in front of the side drapes.
  for(let i=0;i<6;i++){
    const x=i*222-105
    c.save();c.translate(x,0)
    const drop=i===0||i===5?90:i===1||i===4?66:49
    const d='M0 -10Q111 '+(drop*2)+' 222 -10V-60H0Z'
    c.save();c.translate(0,9);path(d,'#140c2e88');c.restore()
    path(d,gradient(0,-10,0,drop,'#170e2b','#391335','#68234a','#31122e'),braid,3)
    for(let j=1;j<=4;j++)path('M0 -18Q111 '+(drop*2-j*17)+' 222 -18',null,j%2?'#190c2d88':'#b850605c',6)
    for(let j=2;j<31;j++){
      const t=j/32
      dot(t*222,-10+2*(drop*2+10)*t*(1-t)+5,1.6,'#edb265')
    }
    c.restore()
  }
  rect(0,445,W,35,gradient(0,445,0,480,'#724139','#3c2730','#140f20'))
  rect(0,446,W,3,'#c4854a')
  for(let j=0;j<21;j++) {
    const x=32+j*52.8
    glow(x,457,19,'#ffae5377')
    path('M'+(x-10)+' 465l4 -8h12l4 8Z','#1c172a')
    oval(x,455,6,3,'#ffe497')
    dot(x,454,2,'#ffffe0')
  }
  rect(0,466,W,14,'#140f21')
  rect(0,467,W,1.5,'#97603b')
}
function paper() {
  const rand=dice(653)
  const data=c.createImageData(W,H)
  for(let i=0;i<data.data.length;i+=4) {
    const v=rand()*255
    data.data[i]=data.data[i+1]=data.data[i+2]=v
    data.data[i+3]=12
  }
  c.putImageData(data,0,0)
}
function ship() {
  c.save();c.translate(174,151)
  path('M-150 -18L-101 -13L-84 -23H49L112 -36L149 -38L120 5L-119 9Z','#191831','#e69253',3)
  path('M-143 -9Q8 6 137 -21L117 8L-118 12Z',gradient(0,-16,0,10,'#c54b3f','#f7804e','#843445'))
  path('M-147 -15Q25 1 144 -30',null,'#f8c46b',3)
  for(let i=0;i<11;i++)dot(-98+i*20,-8-Math.max(0,i-5)**1.4*1.6,2.4,'#ffb360')
  rect(-97,-55,183,34,'#d77947')
  rect(-92,-52,175,29,'#602d3b')
  rect(-66,-85,123,30,'#de9451')
  rect(-61,-80,113,22,'#653345')
  rect(-49,-104,58,18,'#c9834d')
  rect(-45,-101,49,13,'#442343')
  path('M-115 -58H106V-53H-115Z M-78 -85L-67 -90H59L69 -85H-78Z M-56 -105L-49 -110H10L21 -105Z','#351936','#fbc678',1.8)
  for(let i=0;i<4;i++)rect(-43+i*12,-100,8,10,'#ffdb83')
  rect(26,-128,16,38,'#331e34')
  rect(25,-122,18,8,'#da5544')
  rect(23,-129,22,4,'#301e35')
  for(const [x,y] of [[-98,-60],[85,-137]]) {
    rect(x,y,3,-y-25,'#4e3241')
    path('M'+x+' '+y+'l-32 6l32 7Z','#f46845')
  }
  path('M-110 -69Q-5 -43 86 -131L135 -37M-143 -28H-95V-15M84 -34L131 -46V-36',null,'#f9c38b',1.5)
  for(let i=0;i<20;i++) {
    const t=i/19, x=(1-t)*(1-t)*-110+2*t*(1-t)*-5+t*t*86
    const y=(1-t)*(1-t)*-69+2*t*(1-t)*-43-t*t*131
    dot(x,y,2.1,'#fff3b7')
    glow(x,y,7,'#ffc7438a')
  }
  for(const x of [-104,-70,62,86]) {
    c.beginPath();c.arc(x,-19,7,0,tau);c.strokeStyle='#ed8343';c.lineWidth=3;c.stroke()
    rect(x-2,-27,4,3,'#fbe4ab');rect(x-2,-14,4,3,'#fbe4ab')
  }
  c.restore()
}
function whaleBody() {
  c.save();c.translate(24,87)
  const shape='M0 5C3 -37 61 -55 127 -50C215 -44 249 4 315 -35L332 -31C303 15 262 36 210 42C97 74 9 44 0 5Z'
  c.save();c.translate(5,10);path(shape,'#0c163a70');c.restore()
  path(shape,gradient(0,-54,0,57,'#95d5cb','#3d9da7','#27587a','#164367'),'#f7dda0',2)
  path('M126 -48Q177 -64 184 -56Q170 -51 166 -40Z','#53a6af','#badab0',1.5)
  path('M0 4Q29 36 136 21Q188 16 237 36C126 73 9 49 0 4Z','#e7c992')
  c.save();c.clip(new Path2D(shape))
  for(let i=0;i<24;i++) {
    const a=6+i*9
    path('M'+a+' '+(a<42?11+a*.33:26-4*sin(a/81))+'q6 22 33 33',null,'#9b795a',1.6)
  }
  const rng=dice(719)
  for(let i=0;i<150;i++){
    const x=rng()*298,y=rng()*47-44
    dot(x,y,.6+rng()*1.7,'#dae9c27f')
  }
  c.restore()
  path('M1 4Q36 38 116 19',null,'#112947',2.2)
  path('M12 -14Q25 -33 62 -37',null,'#f2edbd98',2.6)
  dot(65,-3,8.5,'#132441')
  dot(64,-5,2.9,'#fff9d6')
  path('M53 -17Q60 -25 74 -19',null,'#234060',2)
  path('M181 -20Q218 -6 241 6M188 -12Q209 -3 219 5',null,'#8bd3c586',1.5)
  c.restore()
}
function whale(t,x,y,gain) {
  c.save();c.translate(x,y)
  c.scale(.89,.89)
  for(const [a,b] of [[115,-44],[294,-12]]) {
    rect(a,-520,1.35,520+b,'#cec4adac')
    dot(a,b,3,'#eabd76')
  }
  c.rotate(-.05+.025*sin(t*.8))
  c.save();c.translate(315,-27);c.rotate(-.35+.17*sin(t*1.5))
  path('M-13 12Q18 0 9 -34Q-28 -49 -29 -79Q8 -78 19 -47Q42 -79 86 -64Q62 -31 29 -31Q27 11 -7 21Z',gradient(0,-81,0,18,'#83cfc6','#348ca0','#1b446b'),'#f0d7a5',2)
  path('M-26 -76Q-2 -63 9 -39 M25 -39Q47 -56 80 -63',null,'#b7d9bb',2)
  c.restore()
  c.drawImage(layers.whale,-24,-87,384,164)
  c.save();c.translate(137,11);c.rotate(.19*sin(t*1.8))
  path('M0 0Q35 1 79 53Q22 51 -2 14',gradient(10,0,0,54,'#37899b','#173d65'),'#97d1bf',2)
  path('M9 10L47 36M17 11L66 48',null,'#7dc4b983',1.7)
  c.restore()
  const height=gain*Math.max(0,sin(t*.94))**2
  for(let j=0;j<26;j++) {
    const f=(t*1.24+j*.237)%1
    const xx=81+(j%2?1:-1)*f*(36+24*sin(88*j))
    const yy=-48-(1-f)*f*296*height+f*f*20
    if(yy<-49)oval(xx,yy,1.8,4,'#d0f7dfda')
  }
  c.restore()
}

function skyCue(scene,t) {
  const age=t-(scene.changed.sky??0)/1000
  c.save()
  c.globalAlpha=scene.changed.sky==null?1:ease(age/.95)
  if(scene.sky==='ribbon') {
    for(let i=0;i<110;i++){
      const x=150+i*7.5, y=145+32*sin(x/131+t*.64)+27*sin(x/76+t*.37)
      rect(x,29,8,y-29,gradient(0,29,0,y,'#b4f2c100','#74d6db29','#8ff7c84f','#9deaec00'))
    }
  } else if (scene.sky==='constellation') {
    const pts=[[235,153],[279,129],[312,136],[338,108],[382,138],[412,119],[453,136]]
    c.strokeStyle='#ffcda585';c.lineWidth=1.2;c.beginPath()
    for(const [x,y] of pts)c.lineTo(x,y)
    c.stroke()
    for(const [x,y] of pts)star(x,y,5+1.6*sin(.7*t+y),'#ffdf95')
  } else if(scene.sky==='clouds') {
    for(let i=0;i<8;i++){
      const x=114+i*113+age*7,y=133+63*sin(i*7.3)
      oval(x,y,81+32*sin(i),4,'#edabe84d')
      oval(x+40,y+6,37,2,'#e6a7de5e')
    }
  } else {
    for(let j=0;j<4;j++) {
      const f=clamp((age-j*1.86)/2.8)
      if(!f || f===1)continue
      const x=784-j*86-215*f,y=53+f*128
      c.globalAlpha=sin(Math.PI*f)
      path('M'+x+' '+y+'l128 -77',null,gradient(x,y,x+127,y-76,'#ffefb6','#ffdb7500'),2)
      star(x,y,6,'#ffdf9a')
    }
  }
  c.restore()
}

function spotlight(x,y,to,width,tint,alpha) {
  c.save()
  c.globalCompositeOperation='screen'
  c.globalAlpha=alpha
  c.translate(x,y);c.rotate(-Math.atan2(to-x,406-y))
  const length=Math.hypot(to-x,406-y)
  for(let j=0;j<4;j++) {
    const a=width*(1-j*.12)
    path('M-9 0H9L'+a+' '+length+'H'+(-a)+'Z',gradient(0,0,0,length,tint+'48',tint+'15',tint+'08'))
  }
  c.restore()
  oval(to,406,width*.74,8,tint+'24')
}
function lightCue(scene,t) {
  const light=scene.light
  const p={amber:['#ffbd67','#ffce7e'],rose:['#ff9171','#ffbc75'],blue:['#50aaff','#54d7ec'],
    lilac:['#b9a2ff','#ffb8cb'],follow:['#ffce77','#ffdb86']}[light]
  if(light==='blue'||light==='lilac') {
    c.save();c.globalAlpha=ease((t-scene.changed.light/1000)/1.44)
    rect(0,0,W,H,light==='blue'?'#055dff50':'#773cc62b');c.restore()
  }
  spotlight(231,18,428+sin(t*.54)*76,135,p[0],.85)
  spotlight(894,15,(light==='follow'?618:731)+cos(t*.65)*74,124,p[1],1)
  if(light==='follow') spotlight(565,0,680+25*sin(t),95,'#ffd164',.67)
}
function wave(y,scale,phase,tint,rim,tide) {
  const width=67*scale
  const rise=(7+tide*6)*scale
  const start=-width+(phase%width)
  const p=new Path2D()
  p.moveTo(start,y)
  for(let j=0;j<Math.ceil(W/width)+2;j++) {
    const x=start+j*width
    p.bezierCurveTo(x+width*.29,y+rise,x+width*.59,y+rise*.57,x+width,y)
  }
  p.lineTo(W,H);p.lineTo(0,H);p.closePath()
  c.save();c.translate(0,4);path(p,'#080e2885');c.restore()
  path(p,tint,rim,1.5)
}
function sea(t,scene) {
  const swell=scene.tide
  rect(0,341,W,116,gradient(0,341,0,467,'#557699','#1e667f','#152950'))
  wave(343,.75,9*t,'#396481','#85a8bf',swell)
  for(let j=0;j<72;j++){
    const x=565+sin(11*j)*((j%15)*5+18)+sin(j+t*1.7)*6
    const y=347+j*.99+sin(t+j*.3)*2
    oval(x,y,1+8*(j%4),.9,'#ffdc8a8e')
  }
  wave(364,.81,-t*15,'#2c6079','#638a9f',swell)
  const on=scene.changed.whale!=null
  const age=t-(scene.changed.whale??0)/1000
  const lift=scene.whale?ease(age/2.5):on?1-ease(age/2.5):0
  if(lift>0) {
    const base=248+sin(t*1.15)*12+(1-lift)*242
    whale(t,523+sin(t*.27)*24,base,lift)
    for(let i=0;i<28;i++) {
      const q=(age*.83+i*.284)%1, x=540+i*10+q*48*sin(i*8)
      const y=384-226*q*(1-q)*lift
      oval(x,y,1.6,3,'#b3e8deaa')
    }
  }
  const progress=ease((t-(scene.changed.direction??0)/1000)/17)
  const x=356+scene.direction*65*(2*progress-1), y=390+sin(t*1.53)*3
  c.save();c.translate(x,y);c.scale(.92,.92);c.rotate(sin(t*1.4)*.03)
  for(let j=0;j<7;j++) {
    const f=(t*.36+j/7)%1
    c.globalAlpha=(1-f)*.5
    dot(35-f*71,-133-f*66,4+12*f,'#ccb4c9')
  }
  c.globalAlpha=1
  c.drawImage(layers.ship,-174,-151,348,180)
  for(let j=0;j<13;j++)rect(-88+j*12.7,-48,8,19,scene.cabins?'#ffcf6d':'#975341')
  for(let j=0;j<8;j++)rect(-57+j*13.4,-77,9,15,scene.cabins?'#fff0a5':'#965040')
  if(scene.cabins)glow(-13,-48,75,'#ffb94b40')
  c.restore()
  wave(389,1.06,22*t,'#224c69','#6eb5bd',swell)
  wave(408,.94,-17*t,'#193d61','#45899e',swell)
  wave(425,1.26,14*t,'#102847','#345570',swell)
}
let layers
function cache() {
  layers={sky:flat(sky),hills:flat(hills),beacon:flat(beacon),curtains:flat(curtain),
    ship:flat(ship,348,180),whale:flat(whaleBody,384,164),grain:flat(paper,W,H,1)}
}
export function paint(canvas,scene,now,clocks={}) {
  if(!layers)cache()
  const dpr=Math.min(2,window.devicePixelRatio || 1)
  const w=Math.min(1800,Math.round(canvas.clientWidth*dpr)), h=Math.round(canvas.clientHeight*dpr)
  if(!w||!h)return
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  c=canvas.getContext('2d',{alpha:false})
  c.setTransform(w/W,0,0,h/H,0,0)
  const t=now/1000
  const projected={...scene,changed:scene.motion??scene.changed}
  const beamTime=(clocks.beam??now)/1000
  const insert=image=>c.drawImage(image,0,0,W,H)
  insert(layers.sky)
  skyCue(projected,(clocks.film??now)/1000)
  insert(layers.hills)
  insert(layers.beacon)
  const y=167+sin(beamTime*.48)*94
  path('M871 165L465 '+(y-42)+'V'+(y+45)+'Z',gradient(465,0,871,0,'#ffdd8f00','#ffdc7524','#fff4bb8f'))
  glow(871,165,25,'#fff798a0')
  sea((clocks.rail??now)/1000,projected)
  lightCue(projected,beamTime)
  for(let j=1;j<=30;j++){
    const x=140+(j*137)%834+4*sin(t*.6+j)
    const y=49+(j*31)%294+8*cos(t*.43+j*14)
    dot(x,y,.6+(j%4)*.31,'#fee3a876')
  }
  if(scene.slate) {
    // The operator may inspect an intercepted slide on a detached replay frame.
    rect(120,53,880,380,'#f1bc68')
    for(let i=0;i<36;i++) {
      const a=i*tau/36
      c.save();c.translate(560,258);c.rotate(a)
      path('M0 0L-29 -280H29Z','#ec9a52')
      c.restore()
    }
    rect(143,116,834,261,'#9b3422')
    c.fillStyle='#ffedc8';c.font='600 106px Playbill,Georgia,serif';c.textAlign='center'
    c.fillText(scene.slate,560,270)
    c.font='600 37px Booth,sans-serif'
    c.fillText('Tonight’s sponsor',560,333)
    c.textAlign='start'
  }
  insert(layers.curtains)
  insert(layers.grain)
}

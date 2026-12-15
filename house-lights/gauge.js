export function gauge(canvas, fraction) {
  const c=canvas.getContext('2d')
  const w=canvas.width, h=canvas.height
  c.clearRect(0,0,w,h)
  const g=c.createLinearGradient(0,0,0,h)
  for(const [p,color] of [[0,'#a66634'],[.11,'#e0ad64'],[.45,'#f7d596'],[1,'#e8b266']])g.addColorStop(p,color)
  c.beginPath()
  c.roundRect(2,2,w-4,h-4,13)
  c.fillStyle=g
  c.fill()
  c.lineWidth=7;c.strokeStyle='#120e1c';c.stroke()
  const angle=value=>-Math.PI/2-.765+Math.sqrt(value)*1.53
  const p=(a,r)=>[160+r*Math.cos(a),217+r*Math.sin(a)]
  for(let i=0;i<=100;i+=5){
    const a=angle(i/100)
    const indices=[0,5,25,50,100]
    const major=indices.includes(i)
    c.beginPath()
    c.moveTo(...p(a,164));c.lineTo(...p(a,major?144:154))
    c.lineWidth=major?3:2
    c.strokeStyle=i>75?'#ad321d':'#3e2d27'
    c.stroke()
    if(major){
      const [x,y]=p(a,182)
      c.font='bold 20px Numeral,monospace'
      c.textAlign='center';c.textBaseline='middle'
      c.fillStyle=c.strokeStyle;c.fillText(i,x,y)
    }
  }
  c.font='bold 18px Numeral,monospace';c.textAlign='center';c.fillStyle='#755331'
  c.fillText('%',160,93)
  c.save();c.beginPath();c.rect(4,4,w-8,h-8);c.clip()
  c.beginPath();c.moveTo(160,217);c.lineTo(...p(angle(Math.min(1,fraction)),170))
  c.lineWidth=5;c.strokeStyle='#9f301d';c.stroke()
  c.restore()
}

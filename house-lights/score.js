// Original short phrases for The Moon Ferry. No samples or remote audio.
const parts = {
  celesta: [69,76,81,83,84,81,76,72, 67,74,79,81,83,79,74,71],
  strings: [62,69,72,77,76,72,69,64, 60,67,71,76,74,71,67,62],
  whale: [57,64,69,71,72,76,81,79, 74,69,72,76,77,74,69,64],
  bell: [69,64,72,76,83,79,76,71, 74,72,69,64,62,69,72,76]
}
export const sampleRate = 44100
const tau = Math.PI*2
export function phrase(theme) {
  const notes=parts[theme]
  const pcm=new Float32Array(sampleRate*7.8)
  const add=(start,note,duration,level,attack,tone)=>{
    const step=tau*440*2**((note-69)/12)/sampleRate
    const a=Math.round(start*sampleRate), count=Math.min(Math.round(duration*sampleRate),pcm.length-a)
    for(let i=0;i<count;i++){
      const s=i/sampleRate
      const env=Math.min(s/attack,1)*(1-i/count)**2
      const phase=i*step
      let v=Math.sin(phase)
      if(tone==='glass')v+=.34*Math.sin(phase*3.012)+.13*Math.sin(phase*5.96)
      if(tone==='bow')v+=.29*Math.sin(phase*2.002)+.22*Math.sin(phase*3+.4*Math.sin(s*22))
      if(tone==='bronze')v+=.45*Math.sin(phase*2.73)+.21*Math.sin(phase*4.04)
      pcm[a+i]+=v*env*level
    }
  }
  const bow=theme==='strings'||theme==='whale'
  for(let i=0;i<notes.length;i++) {
    const t=i*.438
    if(i%4===0){
      add(t,notes[i]-12,2.4,.092,.13,'bow')
      add(t,notes[i]-5,2,.044,.18,'bow')
    }
    add(t,notes[i],bow?1.54:1.04,i%4===0?.139:.101,bow?.098:.012,bow?'bow':'glass')
    if(theme==='bell'&&i%8===0)add(t,notes[i]-12,3,.145,.024,'bronze')
  }
  return pcm
}

export class Orchestra {
  enabled=false
  async enable() {
    this.ctx ??= new AudioContext()
    await this.ctx.resume()
    this.enabled=true
  }
  stop() {
    if(!this.node)return
    const now=this.ctx.currentTime
    this.gain.gain.cancelScheduledValues(now)
    this.gain.gain.setTargetAtTime(0,now,.008)
    this.node.stop(now+.04)
    this.node=null
  }
  sync(booth,frozen) {
    const pit=booth.crew.get('pit')
    if(!this.enabled || frozen || pit.state!=='running' || booth.scene.motion.music==null) {
      this.stop()
      return
    }
    const key=booth.scene.motion.music
    if(this.node && this.key===key)return
    this.stop()
    const offset=(pit.elapsed-key)/1000
    if(offset>=7.8)return
    const pcm=phrase(booth.scene.music)
    this.key=key
    const node=this.node=this.ctx.createBufferSource()
    const gain=this.gain=this.ctx.createGain()
    node.buffer=this.ctx.createBuffer(1,pcm.length,sampleRate)
    node.buffer.copyToChannel(pcm,0)
    node.connect(gain);gain.connect(this.ctx.destination)
    gain.gain.setValueAtTime(0,this.ctx.currentTime)
    gain.gain.linearRampToValueAtTime(.75,this.ctx.currentTime+.03)
    node.start(0,offset)
  }
}

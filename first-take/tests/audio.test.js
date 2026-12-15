import test from 'node:test'
import assert from 'node:assert/strict'
import { readWav, render, writeWav } from '../audio.js'

function riff(kind=1, bits=8, frames=4001, extensible=false) {
  const size=frames*bits/8, header=extensible?68:44
  const buffer=new ArrayBuffer(header+size+(size&1))
  const v=new DataView(buffer)
  const put=(offset,txt)=>new Uint8Array(buffer,offset,txt.length).set(new TextEncoder().encode(txt))
  put(0,'RIFF')
  v.setUint32(4,buffer.byteLength-8,true)
  put(8,'WAVEfmt ')
  v.setUint32(16,header-28,true)
  v.setUint16(20,extensible?65534:kind,true)
  v.setUint16(22,1,true)
  v.setUint32(24,8000,true)
  v.setUint32(28,8000*bits/8,true)
  v.setUint16(32,bits/8,true)
  v.setUint16(34,bits,true)
  if(extensible) {
    v.setUint16(36,22,true)
    v.setUint16(38,bits,true)
    new Uint8Array(buffer,44,16).set([kind,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113])
  }
  put(header-8,'data')
  v.setUint32(header-4,size,true)
  return [buffer, v]
}

test('PCM8 is unsigned and skips an odd-length data pad', () => {
  const [buffer,v]=riff()
  v.setUint8(45,128)
  v.setUint8(46,255)
  const take=readWav(buffer)
  assert.equal(take.length,4001)
  assert.deepEqual(take.channels[0].slice(0,3),Float32Array.of(-1,0,127/128))
})

test('PCM24 and extensible PCM32 preserve signed levels', () => {
  const [wav24]=riff(1,24)
  new Uint8Array(wav24,44,6).set([0,0,128,255,255,127])
  assert.deepEqual(readWav(wav24).channels[0].slice(0,2), Float32Array.of(-1,8388607/8388608))
  const [wav32,v]=riff(1,32,4000,true)
  v.setInt32(68,-1073741824,true)
  assert.equal(readWav(wav32).channels[0][0],-.5)
})

test('float32 rejects invalid levels and NaNs', () => {
  const [wav,v]=riff(3,32)
  v.setFloat32(44,.375,true)
  assert.equal(readWav(wav).channels[0][0], .375)
  for(const sample of [NaN,Infinity,-2]) {
    v.setFloat32(44,sample,true)
    assert.throws(()=>readWav(wav),/levels/)
  }
})

test('bad chunks and unsupported formats fail without constructing a take', () => {
  const [wav,v]=riff()
  assert.throws(()=>readWav(new ArrayBuffer(4)), /WAV/)
  assert.throws(()=>readWav(wav.slice(0,40)), /incomplete/)
  assert.throws(()=>readWav(riff(1,8,3999)[0]), /second/)
  assert.throws(()=>readWav(riff(1,8,960001)[0]), /minute/)
  assert.throws(()=>readWav(riff(7,8)[0]), /uncompressed/)
  v.setUint16(22,4,true)
  assert.throws(()=>readWav(wav),/mono/)
  v.setUint16(22,1,true)
  v.setUint32(40,0xffffffff,true)
  assert.throws(()=>readWav(wav),/incomplete/)
})

test('stereo PCM16 round trip and embedded source comment', () => {
  const ch=Float32Array.from({length:44100},(_,i)=>(i-20000)/32768)
  const source={channels:[ch,ch.map(v=>-v || 0)],rate:44100,length:44100}
  for (const credit of ['','source','one']) {
    const bytes=writeWav(source,credit)
    if(credit) assert.ok(Buffer.from(bytes).includes(credit))
    const result=readWav(bytes)
    assert.equal(result.rate,44100)
    assert.deepEqual(result.channels,source.channels)
  }
})

test('crossfade preserves DC and only the requested sample counts disappear', () => {
  const channels=[new Float32Array(22000).fill(.25), new Float32Array(22000).fill(-.5)]
  const source={rate:16000,length:22000,channels}
  const edits=[{at:12000,remove:3000,fade:192},{at:4000,remove:1000,fade:192}]
  const output=render(source,edits)
  assert.equal(output.length,18000)
  assert.ok(output.channels[0].every(v=>v===.25))
  assert.ok(output.channels[1].every(v=>v===-.5))
  assert.equal(edits[0].at,12000)
  assert.throws(()=>render(source,[edits[0],edits[0]]),/outside/)
  assert.throws(()=>render(source,edits,0,15001),/outside/)
})

test('an audition is the exact corresponding part of the full render', () => {
  const ch=Float32Array.from({length:30000},(_,i)=>Math.sin(i*.012))
  const take={rate:22050,length:30000,channels:[ch]}
  const cuts=[{at:10000,remove:7568,fade:265}]
  const snippet=render(take,cuts,8300,20000)
  const full=render(take,cuts)
  assert.deepEqual(snippet.channels[0],full.channels[0].subarray(8300,20000-7568))
  assert.ok(full.channels[0].every(v=>Math.abs(v)<=1))
})

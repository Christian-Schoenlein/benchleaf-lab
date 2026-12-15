// WAV in, float channel buffers during review, PCM16 out. All intervals are
// half open and expressed in samples of the original recording.
export const maxBytes = 48 * 1024 * 1024
const readTag = (view, offset) => String.fromCharCode(...new Uint8Array(view.buffer, offset, 4))
const malformed = () => { throw new Error('This WAV is incomplete. Try a fresh export.') }

export function readWav(bytes) {
  const view = new DataView(bytes)
  if (bytes.byteLength > maxBytes) throw new Error('Choose a WAV under 48 MB.')
  if (bytes.byteLength < 12 || readTag(view, 0) !== 'RIFF' || readTag(view, 8) !== 'WAVE')
    throw new Error('Choose an uncompressed WAV file.')
  const limit = view.getUint32(4, true) + 8
  if (limit > bytes.byteLength) malformed()
  let fmt, data, size
  for (let offset = 12; offset + 8 <= limit;) {
    const tag = readTag(view, offset)
    const n = view.getUint32(offset + 4, true)
    offset += 8
    if (offset + n > limit) malformed()
    if (tag === 'fmt ' && n >= 16) {
      let kind = view.getUint16(offset, true)
      if (kind === 0xfffe && n >= 40 && view.getUint16(offset + 16, true) >= 22) {
        const guid = new Uint8Array(bytes, offset + 28, 12)
        if ([0,0,16,0,128,0,0,170,0,56,155,113].every((v, i) => guid[i] === v))
          kind = view.getUint32(offset + 24, true)
      }
      fmt = { kind, count: view.getUint16(offset + 2, true), rate: view.getUint32(offset + 4, true),
        stride: view.getUint16(offset + 12, true), bits: view.getUint16(offset + 14, true) }
    }
    if (tag === 'data' && data == null) { data = offset; size = n }
    offset += n + (n & 1)
  }
  if (!fmt || !size) malformed()
  const { kind, count, rate, stride, bits } = fmt
  if (count < 1 || count > 2 || rate < 8000 || rate > 96000)
    throw new Error('Choose mono or stereo audio at 8 to 96 kHz.')
  if (!(kind === 3 && bits === 32 || kind === 1 && [8, 16, 24, 32].includes(bits)))
    throw new Error('Use an uncompressed PCM or 32-bit float WAV.')
  const width = bits / 8
  if (stride !== count * width || size % stride) malformed()
  const length = size / stride
  if (length < rate / 2 || length > rate * 120)
    throw new Error('Choose a clip between half a second and two minutes.')
  const channels = Array.from({length: count}, () => new Float32Array(length))
  let p = data
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < count; c++, p += width) {
      let value
      if (kind === 3) value = view.getFloat32(p, true)
      else if (bits === 8) value = (view.getUint8(p) - 128) / 128
      else if (bits === 16) value = view.getInt16(p, true) / 32768
      else if (bits === 24) value = (view.getInt16(p + 1, true) * 256 + view.getUint8(p)) / 8388608
      else value = view.getInt32(p, true) / 2147483648
      if (!Number.isFinite(value) || Math.abs(value) > 1)
        throw new Error('This WAV has out-of-range levels. Normalize it below full scale first.')
      channels[c][i] = value
    }
  }
  return { channels, length, rate }
}

export function writeWav({ channels, length, rate }, credit = '') {
  // LIST/INFO is optional. Only the bundled recording gets a generated source note.
  const info = credit ? new TextEncoder().encode(credit + '\0') : null
  const extra = info ? 20 + info.length + (info.length & 1) : 0
  const bytes = 2 * channels.length * length
  const out = new DataView(new ArrayBuffer(44 + bytes + extra))
  const tag = (p, text) => new Uint8Array(out.buffer, p, 4).set(new TextEncoder().encode(text))
  tag(0,'RIFF')
  out.setUint32(4, out.byteLength - 8, true)
  tag(8,'WAVE')
  tag(12,'fmt ')
  out.setUint32(16, 16, true)
  out.setUint16(20, 1, true)
  out.setUint16(22, channels.length, true)
  out.setUint32(24, rate, true)
  out.setUint32(28, channels.length * 2 * rate, true)
  out.setUint16(32, channels.length * 2, true)
  out.setUint16(34, 16, true)
  tag(36,'data')
  out.setUint32(40, bytes, true)
  let p = 44
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < channels.length; c++, p += 2)
      out.setInt16(p, Math.max(-32768, Math.min(32767, Math.round(channels[c][i] * 32768))), true)
  }
  if (info) {
    tag(p,'LIST')
    out.setUint32(p + 4, extra - 8, true)
    tag(p + 8,'INFO')
    tag(p + 12,'ICMT')
    out.setUint32(p + 16, info.length, true)
    new Uint8Array(out.buffer, p + 20, info.length).set(info)
  }
  return out.buffer
}

export function render(source, edits = [], start = 0, end = source.length) {
  const cuts = edits.filter(e => e.remove && e.at < end && e.at + e.remove > start)
    .sort((a,b) => a.at - b.at)
  let read = start
  let length = end - start
  for (const cut of cuts) {
    if (cut.remove <= 0 || cut.at < read || cut.at + cut.remove + cut.fade > end)
      throw new Error('Cut outside the audition window')
    read = cut.at + cut.remove + cut.fade
    length -= cut.remove
  }
  const channels = source.channels.map(input => {
    if (!cuts.length) return input.subarray(start, end)
    const output = new Float32Array(length)
    let src = start, dst = 0
    for (const {at, remove, fade} of cuts) {
      output.set(input.subarray(src, at), dst)
      dst += at - src
      // Complementary raised cosines preserve a constant bed and cannot clip.
      for (let i = 0; i < fade; i++) {
        const blend = .5 - .5 * Math.cos(Math.PI * (i + 1) / (fade + 1))
        output[dst++] = input[at + i] * (1 - blend) + input[at + remove + i] * blend
      }
      src = at + remove + fade
    }
    output.set(input.subarray(src, end), dst)
    return output
  })
  return { rate: source.rate, length, channels }
}

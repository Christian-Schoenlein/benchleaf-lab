const ink = '#202820', accent = '#c74a1c', soft = '#777c70'
function prepare(canvas) {
  const scale = Math.min(3, window.devicePixelRatio || 1)
  const w = canvas.clientWidth, h = canvas.clientHeight
  const pixels = Math.round(w * scale), lines = Math.round(h * scale)
  if (canvas.width !== pixels || canvas.height !== lines) {
    canvas.width = pixels
    canvas.height = lines
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return {ctx, w, h, scale}
}

export function maximum({channels}) {
  let peak = .001
  for (const ch of channels)
    for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]))
  return peak
}

function peaks(ctx, audio, w, center, height, peak, color, density) {
  if (!w) return
  const step = 1 / density, dt = audio.length * step / w
  const scale = x => Math.asinh(x * 13 / peak) * height / 3.26
  ctx.fillStyle = color
  ctx.beginPath()
  let a = 0
  for (let j = 0; j < w * density; j++) {
    const b = Math.min(audio.length, Math.round((j+1) * dt))
    let hi = 0, lo = 0
    for (const ch of audio.channels) {
      for (let i = a; i < b; i++) {
        hi = Math.max(hi, ch[i])
        lo = Math.min(lo, ch[i])
      }
    }
    const start = center - scale(hi)
    ctx.rect(j * step, start, step, Math.max(.8, center - scale(lo) - start))
    a = b
  }
  ctx.fill()
}

function ruler(ctx, w, h, duration, offset, mobile) {
  const unit = duration / w * (mobile ? 60 : 100)
  const delta = [.1,.2,.5,1,2,5,10,15,20,30,60].find(v => v >= unit) || 60
  const minor = delta / 5
  ctx.font = (mobile ? '11px' : '13px') + ' Tape, monospace'
  for (let i = Math.ceil(offset / minor - .00001); i * minor <= duration + offset + .00001; i++) {
    const x = Math.round((i * minor - offset) / duration * w)
    const major = i % 5 === 0
    ctx.fillStyle = major ? '#989a8d' : '#c6c6b9'
    ctx.fillRect(x, 24, 1, major ? 11 : 5)
    ctx.fillRect(x, h - (major ? 11 : 5), 1, major ? 11 : 5)
    if (!major) continue
    const text = Number((i * minor).toFixed(2)) + 's'
    ctx.fillStyle = '#65685d'
    ctx.textAlign = x < 22 ? 'left' : x > w - 22 ? 'right' : 'center'
    ctx.fillText(text, x, 14)
  }
  ctx.fillStyle = '#b6b7a9'
  ctx.fillRect(0, 24, w, 1)
  ctx.fillRect(0, h - 1, w, 1)
}

export function draw(canvas, audio, peak, offset, cut, seams = []) {
  const {ctx, w, h, scale} = prepare(canvas)
  if (!w || !audio.length) return
  const mobile = w < 640
  const mid = (h + 24) / 2
  ruler(ctx, w, h, audio.length/audio.rate, offset/audio.rate, mobile)
  ctx.fillStyle = '#b6b7a9'
  ctx.fillRect(0, mid, w, 1)
  const x = pos => Math.round(w * pos / audio.length)
  const render = tone => peaks(ctx, audio, w, mid, (h - 36) * .5, peak, tone, scale)
  render(ink)
  for (const seam of seams) {
    ctx.fillStyle = accent
    ctx.fillRect(x(seam) - 1, 24, 2, h - 24)
  }
  if (!cut) return
  const a = x(cut.at), b = Math.max(a + 1, x(cut.at + cut.remove))
  ctx.save()
  ctx.beginPath()
  ctx.rect(a, 24, b - a, h - 24)
  ctx.clip()
  ctx.fillStyle = '#fae5d4'
  ctx.fillRect(a, 24, b - a, h - 24)
  ctx.strokeStyle = '#efb693'
  ctx.lineWidth = .9
  ctx.beginPath()
  for (let i = a-h; i < b; i += mobile ? 8 : 10) {
    ctx.moveTo(i, h)
    ctx.lineTo(i + .6*(h-24), 24)
  }
  ctx.stroke()
  render(accent)
  ctx.restore()
  ctx.fillStyle = accent
  for (const edge of [a,b]) {
    ctx.fillRect(edge - 1, 24, 2, h - 24)
    ctx.fillRect(edge - 4, 24, 8, 4)
    ctx.fillRect(edge - 4, h - 4, 8, 4)
  }
}

export function overview(canvas, audio, peak, start, end, cut, cursor, joins) {
  const {ctx, w, h, scale} = prepare(canvas)
  if (!w) return
  const x = index => Math.round(w * index / audio.length)
  if (end > start) {
    ctx.fillStyle = '#e9e9df'
    ctx.fillRect(x(start), 0, x(end) - x(start), h)
  }
  peaks(ctx, audio, w, h/2, h*.44, peak, soft, scale)
  ctx.fillStyle = accent
  if (cut) {
    const left = x(start + cut.at), right = x(start + cut.at + cut.remove)
    ctx.fillStyle = '#d654254d'
    ctx.fillRect(left, 0, Math.max(2, right-left), h)
    ctx.fillStyle = accent
    ctx.fillRect(left, 0, 1, h)
    ctx.fillRect(right, 0, 1, h)
  }
  for (const join of joins) ctx.fillRect(x(join), 0, 1.5, h)
  if (cursor != null) {
    ctx.fillStyle = ink
    ctx.fillRect(x(cursor), 0, 2, h)
  }
}

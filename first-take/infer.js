// A small on-device model for spoken tape. No transcript or clip identifiers
// enter the detector, planner or feedback loop.
const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x))
const dB = power => 10 * Math.log10(Math.max(1e-10, power))
const quantile = (sorted, p) => sorted[Math.floor((sorted.length - 1) * p)]
const sort = a => a.sort((x, y) => x - y)
const normal = (x, mean, variance) => Math.exp(-.5 * (x - mean) ** 2 / variance) / Math.sqrt(variance)

// Two-component Gaussian mixture. The quiet component is initialized near
// the floor. A variance floor and priors protect flat or very short recordings.
function fit(levels) {
  const values = sort(levels.slice())
  let low = quantile(values, .10), high = quantile(values, .90)
  // A single short pause can occupy less than a tenth of a long take.
  // Widen the initial bracket, requiring at least 28 frames in the tail.
  if (high - low < 14) {
    const tail = Math.min(.10, 28 / values.length)
    low = quantile(values, tail)
    high = quantile(values, 1 - tail)
  }
  let a = low, b = high, s = 36, t = 100, prior = .45
  const probability = x => {
    const qa = prior * normal(x, a, s)
    const qb = (1 - prior) * normal(x, b, t)
    return qa / (qa + qb + 1e-100)
  }
  for (let it = 0; it < 18; it++) {
    let count = 0, m = 0, n = 0, u = 0, v = 0
    for (const x of values) {
      const q = probability(x)
      count += q
      m += x * q
      n += x * (1 - q)
      u += x * x * q
      v += x * x * (1 - q)
    }
    if (count < 1 || count > values.length - 1) break
    a = m / count
    b = n / (values.length - count)
    s = Math.max(4, u / count - a * a)
    t = Math.max(9, v / (values.length - count) - b * b)
    prior = clamp(count / values.length, .03, .97)
  }
  if (a > b) {
    const copy = [a,s]
    a = b
    s = t
    b = copy[0]
    t = copy[1]
    prior = 1 - prior
  }
  return { floor: a, foreground: b, low, high, probability }
}

// 10 ms frames. Keep the loudest channel for each feature separately so
// opposite stereo phases and one-sided consonants can't cancel.
function features({channels, rate, length}) {
  const frames = []
  const bass = 1 - Math.exp(-2 * Math.PI * 350 / rate)
  const mid = 1 - Math.exp(-2 * Math.PI * 1900 / rate)
  const state = channels.map(() => [0, 0])
  for (let k = 0; k < Math.floor(length * 100 / rate); k++) {
    const first = Math.round(k * rate / 100), last = Math.round((k + 1) * rate / 100)
    let energy = 0, hiss = 0, body = 0, peak = 0
    for (let c = 0; c < channels.length; c++) {
      let [low, high] = state[c]
      let e = 0, h = 0, b = 0
      const x = channels[c]
      for (let i = first; i < last; i++) {
        const sample = x[i]
        e += sample * sample
        low += bass * (sample - low)
        high += mid * (sample - high)
        b += (high - low) ** 2
        h += (sample - high) ** 2
        peak = Math.max(peak, sample * sample)
      }
      state[c] = [low, high]
      energy = Math.max(energy, e)
      hiss = Math.max(hiss, h)
      body = Math.max(body, b)
    }
    const size = last - first
    frames.push({ db: dB(energy / size), hiss: dB(hiss / size), body: dB(body / size), peak: dB(peak) })
  }
  return frames
}

function context(frames, from, to, gate) {
  const voiced = frames.slice(Math.max(from, 0), to).filter(f => f.db > gate + 5)
  if (voiced.length < 6) return null
  return ['db', 'body', 'hiss'].map(key =>
    quantile(sort(voiced.map(f => key === 'db' ? f.db : f[key] - f.db)), .5))
}

export function analyze(source) {
  const {rate} = source
  const frames = features(source)
  const model = fit(frames.map(f => f.db))
  const {floor, foreground, low, high} = model
  const gaps = []
  const report = { gaps, floor, foreground, rate, length: source.length }
  if (high - low < 14 || foreground - floor < 12 || high < -66) return report
  // Posterior alone can include a soft syllable in a quiet component.
  // Limit level, high frequencies and transient peaks independently.
  const gate = Math.min(-30, high - 14, low + clamp(.23 * (high - low), 5, 14))
  const quiet = frames.filter(f => f.db <= gate)
  if (!quiet.length) return report
  const hissGate = quantile(sort(quiet.map(f => f.hiss)), .25) + 6
  const bodyGate = quantile(sort(quiet.map(f => f.body)), .25) + 8
  const peakGate = Math.min(gate + 11, quantile(sort(quiet.map(f => f.peak)), .25) + 10)
  const isQuiet = f => f.db <= gate && f.hiss <= hissGate && f.body <= bodyGate
    && f.peak <= peakGate && model.probability(f.db) >= .64
  const scale = i => Math.round(i * rate / 100)
  for (let i = 0; i < frames.length;) {
    if (!isQuiet(frames[i])) { i++; continue }
    const start = i
    while (i < frames.length && isQuiet(frames[i])) i++
    const end = i
    if (end - start < 44 || !start || end === frames.length) continue
    const left = context(frames, start - 125, start, gate)
    const right = context(frames, end, end + 125, gate)
    if (!left || !right) continue
    const span = frames.slice(start, end)
    const room = sort(span.map(f => f.db))
    const noise = quantile(room, .5)
    const variation = clamp((quantile(room,.95) - quantile(room,.05)) / 9)
    // An acoustic change can be a new voice, a turned head or a new sound.
    // In all cases we buy a little space on the seam.
    const change = clamp(Math.hypot((left[0]-right[0])/23, (left[1]-right[1])/12, (left[2]-right[2])/18))
    const keep = scale(Math.round(31 + 16 * change + 10 * variation))
    const from = scale(start), to = scale(end), length = to - from
    const max = length - keep
    if (max < scale(8)) continue
    const confidence = span.reduce((s,f) => s + model.probability(f.db), 0) / span.length
    gaps.push({ id: from, from, to, length, max, confidence, variation, change, noise,
      margin: (left[0] + right[0]) / 2 - noise,
      levels: span.map(f => [f.db, f.hiss, f.body]) })
  }
  return report
}

// Candidate joins stay in the middle half of the remaining room tone.
// Search there for matching local energy and spectrum on the two sides.
export function splice(gap, amount, rate) {
  const remove = clamp(Math.round(amount), 0, gap.max)
  const fade = Math.round(rate * .012)
  const tail = gap.length - remove - fade
  const scale = rate / 100
  let best = Infinity, at = Math.round(tail / 2)
  const band = i => gap.levels[clamp(i,0,gap.levels.length-1)]
  for (let j = Math.ceil(.30 * tail / scale); j <= .70 * tail / scale; j++) {
    let cost = 8 * Math.abs(j * scale / tail - .5)
    for (let k = -1; k <= 1; k++) {
      const a = band(j + k), b = band(j + k + Math.round(remove / scale))
      cost += .32 * Math.abs(a[0] - b[0]) + .13 * Math.abs(a[1] - b[1]) + .16 * Math.abs(a[2] - b[2])
    }
    if (cost < best) { best = cost; at = Math.round(j * scale) }
  }
  return { id: gap.id, at: gap.from + at, remove, fade }
}

// Kernel regression over the editor's decisions on this take. Preserve
// more time around pauses similar in length, timbre change and stability.
// Only costs change. The detector's boundaries never become less strict.
export function preference(gap, decisions, byId) {
  let weight = .55, signal = 0
  for (const edit of decisions) {
    const other = byId.get(edit.id)
    if (!other) continue
    const d = (Math.log(gap.length / other.length) / .64) ** 2
      + ((gap.change - other.change) / .53) ** 2
      + ((gap.variation - other.variation) / .55) ** 2
    const w = Math.exp(-d / 2)
    const feedback = !edit.remove ? 1 : (edit.offered - edit.remove) / other.max - .12
    weight += w
    signal += w * feedback
  }
  return clamp(signal / weight, -.6, .9)
}

export function plan(report, target, decisions = []) {
  const {length, rate, gaps} = report
  const byId = new Map(gaps.map(gap => [gap.id, gap]))
  const used = new Set(decisions.map(edit => edit.id))
  const current = length - decisions.reduce((total, e) => total + e.remove, 0)
  const need = Math.max(0, current - target)
  const available = gaps.filter(gap => !used.has(gap.id))
  const capacity = available.reduce((sum,g) => sum + g.max, 0)
  const result = { current, need, capacity, count: 0, next: null }
  if (!need || !available.length) return result
  // Multiple-choice knapsack over time saved. Each gap offers six depths
  // plus a precise final fit. Keep the cheapest path at each time bin.
  // Exact sample counts travel with each path, including unusual rates.
  const unit = Math.max(Math.round(rate / 100), Math.ceil(need / 2000))
  const goal = Math.min(capacity, need)
  const stop = Math.ceil(goal / unit)
  const best = new Array(stop + 1)
  best[0] = { cost: 0, saved: 0 }
  for (const gap of available) {
    const caution = preference(gap, decisions, byId)
    const risk = .6 * gap.variation + .76 * gap.change + 2 * (1-gap.confidence) + 1.8 * caution
    for (let k = stop - 1; k >= 0; k--) {
      const prev = best[k]
      if (!prev) continue
      const remaining = goal - prev.saved
      for (let j = 1; j <= 6; j++) {
        const remove = Math.min(remaining, Math.round(gap.max * j / 6))
        const saved = prev.saved + remove
        const slot = saved === goal ? stop : Math.floor(saved / unit)
        if (slot <= k) continue
        const cost = prev.cost + 2.4 + risk + (1.3 + caution) * (remove / gap.max) ** 2
        if (!best[slot] || best[slot].cost > cost)
          best[slot] = { prev, saved, cost, gap, remove, caution, risk }
        if (remove === remaining) break
      }
    }
  }
  // Coarse bins can hide a feasible path just shy of a boundary.
  // Saturating the available gaps in order always reaches the safe limit.
  const path = []
  if (best[stop]) {
    for (let link = best[stop]; link.prev; link = link.prev) path.push(link)
  } else {
    let remaining = goal
    for (const gap of available.slice().sort((a,b) => b.max - a.max)) {
      if (!remaining) break
      const remove = Math.min(remaining, gap.max)
      path.push({gap, remove, risk: 0, caution: 0})
      remaining -= remove
    }
  }
  // Put the biggest low-risk win in front of the editor first.
  path.sort((a,b) => b.remove / (2 + b.risk) - a.remove / (2 + a.risk))
  const {gap, remove, caution} = path[0]
  return { ...result, count: path.length, next: {gap, caution, ...splice(gap, remove, rate)} }
}

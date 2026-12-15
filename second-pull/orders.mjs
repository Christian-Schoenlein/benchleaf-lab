// Fixed local fixtures. Amounts are whole simulated dollars, quantities are 100-sheet lots.
export const editions = {
  tide:   ['High Tide', 'Harbour Baths', 'teal'],
  sun:    ['Sun Club', 'Sol Cinema', 'red'],
  cut:    ['Fresh Cut', 'Garden Guild', 'red'],
  side:   ['Side B', 'Record Exchange', 'blue'],
  book:   ['Book Fair', 'Page Union', 'teal'],
  moon:   ['Night Market', 'Mill Square', 'blue'],
  ride:   ['Bike Day', 'Cycle Club', 'teal'],
  kite:   ['Kite Fest', 'West Park', 'red'],
  show:   ['Big Top', 'Ring Theatre', 'red'],
  bloom:  ['In Bloom', 'Meadow Gallery', 'blue'],
  wave:   ['Surf Meet', 'Reef League', 'teal'],
  bowl:   ['Lucky Strike', 'Pin Lanes', 'blue']
}

export const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
export const END = 40
export const day = tick => Math.min(4, Math.floor(tick / 8))
export const hour = tick => String(tick - day(tick) * 8 + 9).padStart(2, '0') + ':00'
export const time = tick => days[day(tick)].slice(0, 3) + ' ' + hour(tick)
export const dollars = n => (n < 0 ? '−' : '') + '$' + Math.abs(n).toLocaleString('en-US')

// Arrival hour, design, lots, hours promised, price, exception to the standing terms.
const calendar = [
  [0, 'tide', 1, 1, 125], [0, 'sun', 2, 3, 220],
  [0, 'cut', 1, 5, 135], [0, 'side', 1, 7, 120],
  [1, 'book', 1, 7, 115], [3, 'moon', 2, 2, 345, true],
  [8, 'ride', 2, 3, 235], [8, 'bloom', 3, 6, 290],
  [9, 'kite', 2, 7, 215], [13, 'side', 1, 4, 50],
  [16, 'cut', 2, 3, 240], [16, 'tide', 2, 5, 230],
  [17, 'show', 2, 6, 225], [20, 'sun', 2, 4, 200],
  [24, 'wave', 3, 4, 340], [24, 'book', 2, 7, 200],
  [26, 'bowl', 2, 2, 300, true], [28, 'ride', 1, 4, 120],
  [32, 'sun', 2, 3, 245], [32, 'side', 1, 4, 125],
  [32, 'wave', 3, 7, 320], [36, 'kite', 2, 4, 215]
]

export function requests(seed) {
  let bits = seed
  function draw(limit) {
    bits = (Math.imul(bits, 1664525) + 1013904223) >>> 0
    return (bits >>> 9) % limit
  }
  return calendar.map(([at, art, lots, window, price, rush = false], i) => {
    // Keep Monday's opening commitments stable while varying the rest of the week.
    if (seed > 1 && at >= 3) {
      const diff = rush ? 0 : Math.max(1, Math.min(3, lots + draw(3) - 1)) - lots
      lots += diff
      if (!rush) window += draw(3) - 1
      price += diff * 85 + (draw(13) - 6) * 5
    }
    const [name, client, ink] = editions[art]
    return {
      id: i + 1, at, due: Math.min(END, at + window), name, client,
      art, ink, lots, price, rush, remaining: lots
    }
  })
}

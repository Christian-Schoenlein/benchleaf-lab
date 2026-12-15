const strokes = {
  guide: '<path d="M2 5q6-2 10 1q4-3 10-1v15q-6-2-10 1q-5-3-10-1ZM12 6v15"/>',
  reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/>',
  play: '<path d="M6 4l14 8l-14 8Z" fill="currentColor"/>',
  pause: '<path d="M6 4h3v16H6ZM15 4h3v16h-3Z" fill="currentColor"/>',
  next: '<path d="M4 5l11 7l-11 7ZM19 5v14"/>',
  back: '<path d="M20 5L9 12l11 7ZM5 5v14"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  replay: '<path d="M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v5l3 2"/>',
  inbox: '<path d="M2 13l4-9h12l4 9v7H2ZM2 13h6l2 3h4l2-3h6"/>',
  arrow: '<path d="M9 5l7 7l-7 7"/>',
  left: '<path d="M15 5l-7 7l7 7"/>',
  expand: '<path d="M7 3H3v4m14-4h4v4M3 17v4h4m10 0h4v-4"/>',
  jobs: '<path d="M8 3h12v15H8ZM4 7v14h12M11 7h6M11 11h4"/>',
  outage: '<path d="M9 3v5M15 3v5M5 8h14v4a7 7 0 0 1-14 0ZM12 19v3M3 2l18 20"/>',
  warn: '<path d="M12 3L2 20h20ZM12 9v5M12 17v.3"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  check: '<path d="M4 12l6 6L20 6"/>',
  journal: '<path d="M5 3h15v18H5ZM3 8h4M3 16h4M10 8h6M10 12h6"/>',
  saved: '<path d="M5 4h12l3 3v13H4V4ZM8 4v6h8V4M8 20v-6h8v6"/>',
  money: '<path d="M12 2v20M18 7c-1-3-11-4-11 1c0 6 11 2 11 8c0 5-10 5-12 1"/>',
  press: '<path d="M4 16h16v5H4ZM12 4v7M6 4h12M6 11h12v2H6Z"/>',
  booking: '<path d="M4 5h16v14H4ZM4 5l8 7l8-7"/>',
  stock: '<path d="M2 8l10-5l10 5l-10 5ZM3 12l9 5l9-5M3 16l9 5l9-5"/>',
  dispatch: '<path d="M3 7l9-4l9 4v10l-9 4l-9-4ZM3 7l9 4l9-4M12 11v10M8 5l9 4v4"/>',
  owner: '<circle cx="12" cy="8" r="4"/><path d="M4 21q0-6 8-6t8 6"/>'
}

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${strokes[name]}</svg>`
}

export const roles = {
  booking: 'Booking', press: 'Press', stock: 'Stockroom', dispatch: 'Dispatch', owner: 'You'
}
export const stamp = actor => `<span class="stamp ${actor}">${icon(actor, 22)}</span>`

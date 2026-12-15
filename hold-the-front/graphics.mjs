const icons = {
  log: '<path d="M5 3h13a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5zM9 3v18m3-13h5m-5 4h4"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 4 2.2Q12 12.6 12 14m0 2.9v.1"/>',
  source: '<circle cx="5" cy="12" r="2.4"/><circle cx="19" cy="5" r="2.4"/><circle cx="19" cy="19" r="2.4"/><path d="M7.4 12H13V5h3m-3 7v7h3"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M11 11h1v5m-1 0h2m-1-8v-.1" stroke-width="2"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="2.4"/>',
  file: '<path d="M5 3h9l5 5v13H5zm9 0v6h5M9 13h6m-6 4h5"/>',
  edit: '<path d="m4 20 1-5L17 3q1-1 2 0l2 2q1 1 0 2L9 19zm10-14 4 4M13 20h8"/>',
  hand: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="m4 8 8 6 8-6M9 3h6"/>',
  time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',
  arrowUp: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  reset: '<path d="M4 4v6h6M4 10a8.6 8.6 0 1 1 2 8"/>',
  zoom: '<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6M7 10h6m-3-3v6"/>',
  minus: '<path d="M5 12h14"/>'
};

export function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
}

// Hand-lettered corrections on the printed proofs.
const script = {
  ok: 'M69 9C64 -4 37 15 38 31C39 51 84 19 70 7Q63 7 62 12 M92 4L78 37 M113 6L84 21L104 36 M123 24L131 34Q140 17 161 2',
  hold: 'M20 5L8 38M42 3L29 37M7 25L47 18 M60 18C50 18 46 35 54 34S67 17 60 18Q58 22 69 20M73 33Q95 9 86 3C80 0 64 43 83 32L92 26M111 17C102 10 88 33 97 32Q102 33 111 17L120 3Q97 48 124 25 M144 6L133 24M131 31L130 33',
  source: 'M35 9C33 0 17 6 12 12S24 18 29 23C36 29 16 41 6 36S7 28 13 27 M46 18C36 18 32 35 40 34S53 17 46 18Q44 22 55 20 M58 17C48 43 62 34 71 18Q63 38 76 31 M82 15L77 32Q84 16 92 15Q94 15 92 20 M109 17C104 9 91 23 95 29Q97 35 112 25 M112 23Q124 22 123 15C121 11 109 23 113 29S129 27 131 25 M136 10C144 -1 161 1 153 11Q148 17 140 21L139 25M137 31L136 33',
  rights: 'M7 39L22 6M9 12C18 6 41 2 36 11Q32 21 15 23L32 36 M44 16Q35 41 50 30M47 8L49 5 M69 17C60 10 46 33 55 32Q60 33 69 17C66 31 52 60 43 48S68 32 78 25 M91 3L76 32C91 13 97 9 91 28Q93 32 101 26 M114 5Q94 43 114 28 M101 15L121 12 M137 13C134 9 116 19 124 22Q142 29 122 31L118 29 M145 8C163 -3 173 4 153 16Q148 18 147 22 M144 29L143 31',
  route: 'M7 39L22 6M9 12C18 6 41 2 36 11Q32 21 15 23L32 36 M50 18C40 18 36 35 44 34S57 17 50 18Q48 22 59 20 M62 17C52 43 66 34 75 18Q67 38 80 31 M99 5Q79 43 99 28 M86 15L106 12 M103 23Q115 22 114 15C112 11 100 23 104 29S120 27 122 25 M133 9L162 6L136 39M132 24L151 19'
};

export function pencil(word) {
  return `<svg class="pencil ${word}" aria-hidden="true" viewBox="0 -3 172 57" fill="none" stroke="currentColor"
    stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round">
    <path d="${script[word]}"/><path d="M24 45Q76 40 154 42L67 47" stroke-width="2.3"/>
  </svg>`;
}

export function marker() {
  return `<svg class="ring" aria-hidden="true" viewBox="0 0 120 48" preserveAspectRatio="none" fill="none"
    stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
    <path d="M89 4C-2 -2 -22 45 45 45C140 47 143 -2 48 6M24 41C0 36 1 17 24 12"/>
  </svg>`;
}

export function stamp(route) {
  return `<span class="stamp ${route}">${route[0].toUpperCase()+route.slice(1)}
    <svg aria-hidden="true" viewBox="0 0 144 62" preserveAspectRatio="none" fill="none" stroke="currentColor">
      <path d="M3 9Q3 3 8 4L136 3Q142 2 141 8L142 53Q142 59 136 59L8 59Q2 60 3 54Z" stroke-width="3.1"/>
      <path d="M14 4L41 3M5 51V24M56 58L131 57M141 23L140 48" stroke-width="1.4"/>
    </svg>
  </span>`;
}

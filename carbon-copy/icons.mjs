const shapes = {
  files: '<rect x="3" y="8" width="14" height="13" rx="2"/><path d="m3 17 4-4 3 3 2-2 5 5M7 5V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 4 2.2Q12 12.6 12 14m0 2.9v.1"/>',
  archive: '<rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9m-11 4h6"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3m-10 0 1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14m-9 4v7m4-7v7"/>',
  check: '<path d="m4 12 5 5L20 6" stroke-width="2.6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M11 11h1v5m-1 0h2m-1-8v-.1" stroke-width="2"/>',
  compare: '<path d="M12 2v20M9 5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4m6-14h4a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-4M7.5 10 5 12l2.5 2m9-4 2.5 2-2.5 2"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  undo: '<path d="m8 4-5 5 5 5M3 9h12a5.5 5.5 0 0 1 0 11H9"/>',
  warn: '<path d="M10.4 4.2a1.8 1.8 0 0 1 3.2 0l8 14a1.7 1.7 0 0 1-1.6 2.6H4a1.7 1.7 0 0 1-1.6-2.6ZM12 9v5m0 3v.1"/>',
  okay: '<circle cx="12" cy="12" r="9.5"/><path d="m7.6 12 3 3 5.8-6"/>',
  shield: '<path d="m12 2 8 3v6q0 7-8 11-8-4-8-11V5Zm-4 9 3 3 5-5"/>',
  print: '<path d="M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6zM17.9 10.5H18"/>',
  gallery: '<rect x="2" y="4" width="20" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 19 6-6 3.5 3.5L17 11l5 5"/>',
  link: '<path d="m10 14 4-4m-5.5-.5L6 12a4.2 4.2 0 0 0 6 6l2.5-2.5M9.5 8.5 12 6a4.2 4.2 0 0 1 6 6l-2.5 2.5"/>',
  stop: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5m0 3v.1"/>',
  equal: '<path d="M4 9h16M4 15h16"/>',
  more: '<path d="m8 8-4 4 4 4m8-8 4 4-4 4"/>'
};

export function icon(name, size = 20) {
  return `<svg width="${size}" height="${size}" class="icon" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
}

// Deliberately loose loops, like a grease pencil on a contact sheet.
export function circle() {
  return `<svg class="grease" aria-hidden="true" viewBox="0 0 140 42" preserveAspectRatio="none">
    <path d="M119 6Q90 -1 44 5C11 9 -3 20 7 28S51 41 92 37S139 24 134 15 104 1 69 4"/>
    <path d="M105 4C66 -1 12 7 5 19S31 42 79 38 138 23 134 17"/>
  </svg>`;
}

const strokes = {
  notes: '<rect x="5" y="3" width="15" height="18" rx="1.5"/><path d="M9 3v18M3 7h3m-3 5h3m-3 5h3M12 8h5m-5 4h3"/>',
  guest: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 7 0 0 1 16 0"/>',
  down: '<path d="M6 9l6 6l6-6"/>',
  right: '<path d="M9 5l7 7l-7 7"/>',
  back: '<path d="M15 5l-7 7l7 7"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  change: '<path d="M4 15L17 2l5 5L9 20l-7 2ZM14 5l5 5M4 15l5 5"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.2q-2 1.1-2 2.7M12 17v.2"/>',
  reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 1 7"/>',
  check: '<path d="M4 12l6 6L20 6"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  letter: '<rect x="2" y="5" width="20" height="14" rx="1"/><path d="M2 5l10 8l10-8M3 18l6-7m12 7l-6-7"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4M8 15h8m-3-3l3 3l-3 3"/>',
  room: '<circle cx="8" cy="8" r="5.5"/><path d="M12 12l9 9m-3-3l3-3m-6 0l2-2M6.5 6.5h.2"/>',
  breakfast: '<path d="M3 8h14v4a7 7 0 1 1-14 0ZM17 9h2a3 3 0 0 1 0 6h-3M4 21h14M7 5q-1-2 0-3m5 3q-1-2 0-3"/>',
  sea: '<path d="M2 14q2 2 5 0t5 0t5 0t5 0M2 19q2 2 5 0t5 0t5 0t5 0M5 11a7 7 0 0 1 14 0M12 4V2"/>',
  garden: '<path d="M3 21L15 9M6 18Q0 3 21 3Q21 23 6 18ZM11 13V8m0 5h6"/>',
  terrace: '<path d="M2 19h20M12 4v15M3 12A9 8 0 0 1 21 12ZM9 12q-1-5 3-8q4 3 3 8"/>',
  tray: '<path d="M2 17h20M4 20h16M4 14q.5-8 8-8t8 8ZM12 6V3M10 3h4"/>',
  download: '<path d="M4 15v5h16v-5M12 3v12M7 10l5 5l5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
}

export function icon(name, size = 21) {
  return `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-linecap="round"
    stroke-width="1.75" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">${strokes[name]}</svg>`
}

const repeat = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('')

export const emblem = `<svg class="emblem" aria-hidden="true" viewBox="0 0 90 72" fill="none" stroke="currentColor" stroke-width="3">
   <g transform="rotate(-27 46 37)" stroke-linejoin="round">
     <path d="M29 32H81V39H78V51H71V44H65V50H59V39H29Z" fill="currentColor"/>
     <path d="M37 33V39M41 32V40" stroke-width="2" stroke="#154336"/>
     <path d="M28 29C15 9 1 29 12 35C0 46 19 61 28 42C42 58 51 35 36 35C49 29 36 16 28 29Z"/>
     <circle cx="26" cy="35.5" r="5" fill="currentColor"/>
     <path d="M13 18Q16 10 29 12Q24 20 13 18M22 57Q31 54 38 62Q26 65 22 57" fill="currentColor" stroke-width="1"/>
   </g>
 </svg>`

export function date(day, short = false) {
  const d = new Date(Date.UTC(2027, 4, 25 + day))
  const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'][d.getUTCMonth()]
  return d.getUTCDate() + ' ' + (short ? month.slice(0, 3) : month)
}

export function postage(day) {
  return `<svg class="postage" viewBox="0 0 200 122" aria-hidden="true">
    <g transform="translate(113 5) rotate(7)" fill="#b53f28">
      <path d="M0 0H82V100H0Z" fill="#fcf1d2" stroke="currentColor" stroke-width="5" stroke-dasharray="3 4.5"/>
      <path d="M4 4H78V96H4Z"/>
      <path d="M9 9H73V91H9Z" fill="none" stroke="#fff1d2" stroke-width="1.5"/>
      <path d="M13 71V40Q15 13 40 14Q67 14 69 40V71Z" fill="none" stroke="#fff1d2"/>
      <g fill="#fff1d2" transform="rotate(19 42 49)">
        <path d="M28 58Q23 38 39 34Q56 28 57 43Q58 62 45 63L42 67L38 64Q31 65 28 58"/>
        <path d="M38 31Q21 34 19 21Q32 17 38 31M41 31Q42 18 57 19Q53 31 41 31"/>
        <path d="M31 54Q26 43 34 39M42 60Q53 55 54 46" fill="none" stroke="#b53f28" stroke-width="2"/>
      </g>
      <text x="41" y="87" fill="#fff1d2" text-anchor="middle" font-family="Display, serif" font-size="17">25</text>
      <path d="M13 81H25M57 81H69" stroke="#fff1d2"/>
    </g>
    <g stroke="currentColor" fill="none" opacity=".8" stroke-width="1.6" transform="translate(68 68) rotate(-13)">
      <circle r="40"/><circle r="35.5"/>
      <path d="M-31-12H31M-31 12H31M0-29L2-23L8-22L3-19L4-14L0-17L-5-14L-4-20L-9-23L-2-23Z"/>
      <path d="M-11 20Q0 31 11 20M-6 18Q0 23 6 18"/>
      <text y="6" fill="currentColor" stroke="none" text-anchor="middle" font-size="17" font-weight="750" font-family="DM, sans-serif">${date(day, true)}</text>
      ${repeat(4, i => `<path d="M41 ${-12 + i * 8}q10-6 20 0t20 0t20 0"/>`)}
    </g>
  </svg>`
}

export function roomKey(number) {
  return `<svg aria-hidden="true" class="gift key" viewBox="0 0 290 150">
    <g stroke="#664523" stroke-width="2.5" stroke-linejoin="round">
      <g transform="translate(38 64) rotate(-11)">
        <path fill="#e1ae47" d="M104-7L225-7L225 0H221V23H212V15H203V24H193V6H104Z"/>
        <path d="M126-2H222M198 16V4M217 16V3" stroke="#fff0a5" stroke-width="3"/>
        <path d="M161-7H169V7H161ZM153-8H157V8H153Z" fill="#c88938"/>
        <ellipse cx="96" rx="39" ry="28" fill="#e5b055"/>
        <ellipse cx="96" rx="31" ry="22" fill="none" stroke="#fff0a5"/>
        <circle cx="73" r="5" fill="#fff2cf"/>
        <path d="M86 10Q73-4 96-15Q120-8 105 10Q96 17 86 10Z" fill="#c48333"/>
        <path d="M91 5Q85 0 96-9Q107 0 101 5Q96 10 91 5Z" fill="#ffe89b" stroke-width="1"/>
      </g>
      <path d="M78 52C74-27 156 14 112 57" fill="none" stroke-width="8"/>
      <path d="M78 52C74-27 156 14 112 57" fill="none" stroke="#efbc60" stroke-width="4"/>
      <g transform="translate(76 31) rotate(18)" stroke="#652f1a">
        <path d="M0 1L41 49Q47 55 41 62L4 114Q1 118-4 114L-42 61Q-46 55-42 49Z" fill="#922e1a"/>
        <path d="M0-1L44 51L0 108L-44 51Z" fill="#bc4027" stroke="#f4ba63" stroke-width="4"/>
        <path d="M0 8L36 51L0 99L-36 51Z" stroke="#ffdc8c" fill="none" stroke-width="1.4"/>
        <circle cy="17" r="4" fill="#fff3cd"/>
        <path d="M-11 72H11M-8 76H8" stroke="#ffd474" stroke-width="1.7"/>
        <text y="65" text-anchor="middle" font-size="47" fill="#fff1b7" stroke="none" font-family="Display,serif" font-weight="800">${number}</text>
      </g>
      <path d="M68 45Q63 16 88 12" fill="none" stroke="#eec261" stroke-width="5"/>
    </g>
  </svg>`
}

export const breakfast = `<svg class="gift cup" viewBox="0 0 270 145" aria-hidden="true" fill="#fff3d3" stroke="#184739" stroke-width="3">
  <ellipse cx="129" cy="111" rx="115" ry="19" fill="#edd3a1"/>
  <ellipse cx="126" cy="106" rx="112" ry="17"/>
  <path d="M144 51Q185 40 180 65Q176 89 144 87Z" fill="#e9b55a"/>
  <path d="M149 59Q177 50 169 66Q166 74 149 79Z"/>
  <path d="M48 51Q49 106 86 110H118Q149 107 154 51Z" fill="#b9412a"/>
  <path d="M61 79Q97 92 141 78M67 89Q98 99 133 87" stroke="#f8ce81" fill="none"/>
  <ellipse cx="101" cy="50" rx="53" ry="12"/>
  <ellipse cx="101" cy="52" rx="45" ry="8" fill="#733d25" stroke="none"/>
  <path d="M90 34Q72 26 93 9M112 30Q96 16 118 3" fill="none" opacity=".6"/>
  <path d="M156 102Q188 68 222 80Q242 85 231 104Q213 109 197 100Q178 114 156 102Z" fill="#efb73b"/>
  <path d="M175 88L186 105M190 82L199 98M211 83L216 101" stroke="#b36022"/>
</svg>`

export const bell = `<svg class="bell" aria-hidden="true" viewBox="0 0 270 146" fill="none" stroke="#573523" stroke-width="2.8" stroke-linejoin="round">
  <ellipse cx="136" cy="127" rx="100" ry="12" fill="#ab7745" opacity=".17" stroke="none"/>
  <path d="M56 102Q43 107 50 117Q28 130 75 132H194Q239 130 220 117Q227 109 212 102Z" fill="#873219"/>
  <path d="M52 119Q134 127 217 119" stroke="#f4b24e" stroke-width="3.6"/>
  <path d="M60 103Q114 111 210 103" stroke="#b65c2a" stroke-width="4"/>
  <ellipse cx="135" cy="102" rx="82" ry="11" fill="#63311e"/>
  <path d="M127 32V16H143V32" fill="#c6842c"/>
  <rect x="116" y="7" width="38" height="13" rx="6.5" fill="#e1a237"/>
  <path d="M123 12H146" stroke="#fff4b1" stroke-linecap="round"/>
  <path d="M59 91Q64 41 113 31Q119 25 134 25Q150 25 157 31Q208 43 211 91Z" fill="#f3be4e"/>
  <path d="M141 32Q191 43 191 96H208Q207 48 164 37Z" stroke="none" fill="#c77d27"/>
  <path d="M131 33Q91 47 89 92H70Q78 43 131 33M129 38Q100 56 105 93H96Q95 58 129 38" stroke="none" fill="#ffe89c"/>
  <path d="M110 32Q133 37 159 32" stroke="#9e6125" stroke-width="2"/>
  <path d="M60 89Q137 95 210 89Q218 89 216 98Q137 108 54 98Q52 89 60 89Z" fill="#d48a30"/>
  <path d="M59 94Q132 101 210 94" stroke="#ffe897" stroke-linecap="round"/>
  <path d="M41 69L22 74M51 50L26 39M67 28L55 13M228 69L248 73M220 50L243 40M204 28L216 14" stroke="#a23624" stroke-linecap="round" stroke-width="4"/>
</svg>`

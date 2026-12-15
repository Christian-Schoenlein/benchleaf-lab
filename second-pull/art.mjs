import { editions } from './orders.mjs'
import { findJob } from './records.mjs'

const ink = '#22224d'
const red = '#e84932'
const paper = '#fff1d2'
const white = '#fff9e8'
const teal = '#157e79'
const sea = '#9ed3c9'
const gold = '#ffc148'
const ochre = '#d79451'
const kraft = '#edbb76'
const slate = '#585f85'
const cream = '#ffdf9a'

function repeat(n, paint) {
  return Array.from({ length: n }, (_, i) => paint(i)).join('')
}

function radial(n, x, y, mark) {
  return repeat(n, i => `<g transform="rotate(${i * 360 / n} ${x} ${y})">${mark}</g>`)
}

function star(x, y, size, color = ink) {
  return `<path fill="${color}" stroke="none" transform="translate(${x} ${y}) scale(${size / 10})" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10"/>`
}

// Block-cut alphabet for the sign over the shop.
const cuts = {
  S: 'M6 0H31V12H13V17L31 24V42L25 48H0V36H18V31L0 24V6Z',
  E: 'M0 0H29V11H13V18H27V29H13V37H29V48H0Z',
  C: 'M6 0H31V18H18V11H13V37H18V30H31V48H6L0 42V6Z',
  O: 'M6 0H26L32 6V42L26 48H6L0 42V6ZM13 11V37H19V11Z',
  N: 'M0 0H13L21 23V0H33V48H21L12 25V48H0Z',
  D: 'M0 0H24L32 8V40L24 48H0ZM13 11V37H19V11Z',
  P: 'M0 0H26L32 6V26L26 32H13V48H0ZM13 10V22H19V10Z',
  U: 'M0 0H13V37H19V0H32V42L26 48H6L0 42Z',
  L: 'M0 0H13V36H29V48H0Z'
}

export function sign() {
  let x = 0
  const letters = Array.from('SECOND PULL').map(c => {
    const path = c === ' ' ? '' : `<path transform="translate(${x} 0)" d="${cuts[c]}"/>`
    x += c === ' ' ? 12 : c === 'E' || c === 'L' ? 32 : 35
    return path
  }).join('')
  return `<svg role="img" aria-label="Second Pull" viewBox="0 0 439 67" class="sign">
    <g transform="translate(33,33)" fill="${red}">
      ${radial(12, 0, 0, '<path d="M-5-32H5L3-6H-3Z"/>')}
      <circle r="13"/><circle fill="${paper}" r="6"/>
    </g>
    <g fill-rule="evenodd" transform="translate(81,8) skewX(-10)">
      <g fill="${ink}">${letters}</g>
    </g>
  </svg>`
}

const designs = {
  tide: [teal, white, `
    <circle cx="60" cy="68" r="29" fill="${gold}"/>
    <path d="M4 96C39 106 40 41 78 52Q98 55 98 77Q91 62 77 69T82 93Q95 102 116 85V134H4Z" fill="${ink}"/>
    <path d="M4 90Q22 100 48 68Q78 31 97 66Q84 50 62 72Q56 90 83 92Q46 98 69 64Q34 116 4 100Z" fill="${white}"/>
    ${repeat(3, i => `<path d="M6 ${108 + i * 7}q14 6 29 0t27 0t28 0t24 0" fill="none" stroke="${sea}" stroke-width="2"/>`)}
  `],
  sun: [gold, ink, `
    ${radial(16, 60, 83, `<path d="M58 31H62L67 72H53Z" fill="${red}"/>`)}
    <circle cx="60" cy="83" r="30" fill="${red}"/>
    <path d="M5 89H115V135H5Z" fill="${ink}"/>
    ${repeat(5, i => `<path d="M${18 + i * 6} ${93 + i * 8}h${84 - i * 12}" stroke="${gold}" stroke-width="4"/>`)}
  `],
  cut: [red, white, `
    <path d="M59 128Q29 107 26 86Q69 89 59 128M60 129Q94 128 99 97Q61 91 60 129" fill="${ink}"/>
    ${radial(8, 58, 76, `<ellipse cx="58" cy="52" rx="11" ry="19" fill="${white}"/>`)}
    <circle cx="58" cy="76" r="17" fill="${ink}"/><circle cx="58" cy="76" r="6" fill="${gold}"/>
  `],
  side: [ink, white, `
    <circle cx="60" cy="83" r="48" fill="${red}"/>
    ${repeat(6, i => `<circle cx="60" cy="83" r="${22 + i * 4}" fill="none" stroke="${ink}" stroke-width="2"/>`)}
    <circle cx="60" cy="83" r="17" fill="${gold}"/><circle cx="60" cy="83" r="5" fill="${ink}"/>
    <path d="M111 37L88 91L70 96L69 89L82 84L103 37Z" fill="${white}"/>
  `],
  book: [sea, ink, `
    <path d="M11 54Q31 43 60 62Q85 41 109 54V124Q84 113 60 132Q34 115 11 124Z" fill="${ink}"/>
    <path d="M18 45Q39 38 59 57V119Q35 105 18 110ZM102 45Q81 38 62 57V119Q83 106 102 110Z" fill="${white}"/>
    <path d="M77 46V99L86 91L94 99V43Z" fill="${red}"/>
    ${star(39, 78, 20, red)}
  `],
  moon: [ink, gold, `
    <path d="M84 42A43 43 0 1 0 102 100A37 37 0 0 1 84 42" fill="${gold}"/>
    ${star(84, 69, 19, red)}${star(27, 44, 8, white)}${star(100, 44, 6, white)}
    <path d="M6 130V120L20 107L35 120L51 107L65 120L80 107L94 120L113 106V134H6Z" fill="${red}"/>
  `],
  ride: [teal, white, `
    <g fill="none" stroke="${ink}" stroke-width="7">
      <circle cx="32" cy="100" r="22"/><circle cx="88" cy="100" r="22"/>
    </g>
    <path d="M32 100L48 71H79L55 100H32M54 100L42 61H34M88 100L75 53H92" fill="none" stroke="${gold}" stroke-width="5"/>
    ${star(25, 50, 12, white)}
  `],
  kite: [red, white, `
    <path d="M60 35L94 64L60 112L25 64Z" fill="${gold}"/>
    <path d="M60 35V112L25 64Z" fill="${ink}"/>
    <path d="M60 112Q57 131 34 121T12 134" stroke="${white}" stroke-width="4" fill="none"/>
    ${star(94, 103, 13, white)}
  `],
  show: [white, ink, `
    <path d="M60 34L88 41L60 48ZM9 85Q50 68 60 47Q73 68 111 85V130H9Z" fill="${red}"/>
    <path d="M60 47L44 86V130H26V85ZM60 47L76 85V130H94V85Z" fill="${gold}"/>
    <path d="M47 130L60 86L73 130Z" fill="${ink}"/>${star(24, 55, 11)}${star(100, 59, 9)}
  `],
  bloom: [ink, white, `
    ${radial(12, 60, 83, `<ellipse cx="60" cy="57" rx="8" ry="24" fill="${sea}"/>`)}
    <circle cx="60" cy="83" r="22" fill="${red}"/>${star(60, 83, 16, gold)}
  `],
  wave: [teal, white, `
    <circle cx="65" cy="85" r="44" fill="${gold}"/>
    <ellipse cx="66" cy="82" rx="13" ry="53" transform="rotate(32 66 82)" fill="${red}"/>
    ${repeat(5, i => `<path d="M5 ${94 + i * 9}q14-7 27 0t29 0t28 0t25 0" stroke="${ink}" stroke-width="6" fill="none"/>`)}
  `],
  bowl: [ink, gold, `
    <path fill="${white}" d="M31 40q11 0 8 18c-6 28 16 31 4 65H19C6 91 28 86 23 58Q19 40 31 40Z"/>
    <path d="M24 64H38V72H24Z" fill="${red}"/>
    <circle cx="75" cy="93" r="35" fill="${red}"/>
    <circle cx="71" cy="71" r="5"/><circle cx="86" cy="73" r="5"/><circle cx="78" cy="84" r="5"/>
  `]
}

function face(art) {
  const [ground, type, drawing] = designs[art]
  const words = editions[art][0].toUpperCase().split(' ')
  const line = (word, y) => `<text x="60" y="${y}" text-anchor="middle" fill="${type}"
    font-family="DM, sans-serif" font-weight="1000" font-size="29" textLength="98" lengthAdjust="spacingAndGlyphs">${word}</text>`
  return `<g stroke="none" fill="${ink}"><path fill="${white}" d="M0 0H120V170H0Z"/>
    <path fill="${ground}" d="M5 5H115V165H5Z"/>${drawing}${line(words[0], 31)}${line(words[1], 159)}</g>`
}

export const print = art => `<svg class="print" aria-hidden="true" viewBox="0 0 120 170">${face(art)}</svg>`

function card(art, x, y, angle, scale) {
  return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">
    <path d="M5 6H124V176H5Z" fill="${ink}" stroke="none" opacity=".14"/>
    <path d="M0 0H120V170H0Z" fill="${white}" stroke-width="4"/>${face(art)}
    <path stroke-width="4" stroke-linejoin="round" fill="${ochre}" d="M53-15L66-17L64 10L55 10Z"/>
    <path d="M56-10H64" stroke-width="3"/>
  </g>`
}

function patterns() {
  return `<defs>
    <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
      <path d="M1 1h2v2H1ZM4 4h2v2H4Z" fill="${ink}" stroke="none"/>
    </pattern>
    <pattern id="etch" width="7" height="8" patternTransform="rotate(32)" patternUnits="userSpaceOnUse">
      <path d="M0 0V8" stroke="${ink}" stroke-width="4"/>
    </pattern>
    <pattern id="gleam" width="6" height="8" patternTransform="rotate(-36)" patternUnits="userSpaceOnUse">
      <path d="M0 0V8" stroke="${paper}" stroke-width="3"/>
    </pattern>
    <pattern id="grain" width="130" height="28" patternUnits="userSpaceOnUse">
      <path d="M3 9H68Q77 9 84 14H118M72 2H128M38 21H90M6 17H28M22 24H36" stroke="${ink}" stroke-width="2" fill="none"/>
    </pattern>
    <clipPath id="window"><path d="M45 317V148A95 95 0 0 1 235 148V317Z"/></clipPath>
  </defs>`
}

function windowView() {
  return `<g stroke-width="4">
    <path d="M24 335V148A116 116 0 0 1 256 148V335Z" stroke="none" fill="#f2d69f"/>
    <path d="M31 308V148A108 108 0 0 1 247 148" stroke="${ochre}" stroke-width="3" fill="none"/>
    <path d="M43 317V148A97 97 0 0 1 237 148V317Z" fill="${ink}"/>
    <g clip-path="url(#window)">
      <path d="M30 42H242V315H30Z" fill="${sea}" stroke="none"/>
      <circle cx="89" cy="157" r="36" fill="${gold}" stroke="none"/>
      <path d="M-5 129H121Q119 114 99 115Q85 81 57 115Q32 109 33 120H8Z
         M149 187H297V142Q242 137 226 161Q198 143 185 177Q162 175 149 187Z" fill="${white}" stroke="none"/>
      <path d="M24 254V198L53 177L84 204V226H105V192H131V215H149V202L182 176L199 191V164H220V222H261V331H20Z" fill="#75aca4" stroke="none"/>
      <path d="M33 301V230H53V214H61V232H91V276H110V240L151 211L185 240H241V327H33Z" fill="${teal}" stroke="none"/>
      <path d="M61 249H67V262H61ZM75 249H81V262H75ZM125 249H135V272H125ZM150 249H158V272H150Z" fill="${cream}" stroke="none"/>
      <path d="M41 151H240M41 222H240M141 49V325M71 79L141 151L210 79" fill="none" stroke-width="9"/>
      <path d="M47 157H235M47 228H235M147 57V315" stroke="${paper}" fill="none" stroke-width="3"/>
      <path d="M88 94q7-4 14 2q3-9 12-9M175 137q8-2 12 3q5-6 12-5" fill="none" stroke-width="3"/>
    </g>
    <path d="M45 317V148A95 95 0 0 1 235 148V317Z" fill="none" stroke-width="6"/>
    <path d="M23 311H256V329H23Z" fill="${kraft}"/>
    <path d="M31 319H235" stroke-width="2"/>
  </g>`
}

function lamp() {
  return `<g transform="translate(270 -1)" stroke-width="4">
    <path d="M0-12V54" stroke-width="5"/>
    <path d="M-9 60V40H9V60" fill="${ink}"/>
    <path d="M-6 45H4M-6 52H4" stroke="${paper}" stroke-width="2"/>
    <circle cy="101" r="18" fill="${gold}"/>
    <path fill="${red}" d="M-57 103Q-55 94-36 87Q-29 54-17 55H17Q29 55 38 87Q58 95 57 103Z"/>
    <path fill="${ink}" stroke="none" d="M6 56Q23 70 21 91L48 99H57L40 88Q27 56 18 56Z"/>
    <path d="M-31 86L-20 65H-11L-22 84Z" fill="${cream}" stroke="none"/>
    <ellipse cy="102" rx="57" ry="5" fill="${cream}" stroke-width="4"/>
    <path d="M-32 119L-40 130M-19 130L-23 142M33 119L42 131M0 131V145" stroke="${ochre}"/>
  </g>`
}

function bench() {
  return `<g stroke-width="5">
    <path d="M9 391L49 359H948L991 391V416H9Z" fill="${kraft}"/>
    <path d="M13 394H988V415H13Z" fill="${ochre}"/>
    <path d="M16 392L50 364H946L985 392Z" fill="url(#grain)" opacity=".55" stroke="none"/>
    <path d="M15 398H983M39 381H956" stroke-width="2" stroke="${cream}"/>
    <path d="M29 403H176M602 408H827M849 408H880M111 409H272M391 402H599" stroke-width="2"/>
    <path d="M38 417H960V462H38Z" fill="${ochre}"/>
    <path d="M39 418H959V435H39Z" fill="${ink}" stroke="none"/>
    ${repeat(4, i => `<g transform="translate(${48 + i * 228} 425)">
      <rect width="217" height="37" fill="${kraft}" rx="2"/>
      <path d="M6 6H211M7 30V6" fill="none" stroke="${cream}" stroke-width="3"/>
      <path d="M18 22H49M169 15H191" stroke-width="2"/>
      <path d="M85 22Q91 7 110 9Q128 8 135 22Z" fill="${ink}"/>
      <path d="M92 19Q108 8 127 18" fill="none" stroke-width="2" stroke="${kraft}"/>
    </g>`)}
    <path d="M24 463H975" stroke-width="7"/>
  </g>`
}

function inkPot(x, y, color, angle) {
  return `<g transform="translate(${x} ${y}) rotate(${angle})" stroke-width="4">
    <ellipse cy="4" rx="28" ry="5" fill="${ink}" stroke="none"/>
    <path d="M-23-46H23V0Q1 8-23 0Z" fill="${white}"/>
    <path d="M-22-39Q0-34 22-39V-8Q3-2-22-7Z" stroke="none" fill="${color}"/>
    <path d="M-25-47Q0-58 25-47V-42Q0-34-25-42Z" fill="${ink}"/>
    <path d="M-20-45Q-7-49 14-47" stroke="${paper}" fill="none" stroke-width="2"/>
    <path fill="${ink}" opacity=".28" stroke="none" d="M9-38H20V0H10Z"/>
    <path d="M-15-33V-15" stroke="${white}" stroke-width="3"/>
    <path d="M-7-16Q-12-19-3-31Q7-18 2-16Q-1-13-7-16" fill="${white}" stroke="none"/>
  </g>`
}

function supplies(stock) {
  const count = Math.ceil(stock / 100)
  return `<g stroke-width="4">
    <path d="M50 367H244L268 389H21Z" stroke="none" fill="${ink}" opacity=".6"/>
    <path d="M50 312L38 211L47 207L64 310ZM69 309L80 208L88 208L80 315Z" fill="${kraft}"/>
    <path d="M36 232Q11 218 30 180Q44 186 50 226Z" fill="${ink}"/>
    <path d="M28 211L33 227L47 224L42 209Z" fill="${paper}"/>
    <path d="M78 219L80 199Q68 190 84 161Q104 181 94 201L89 220Z" fill="${red}"/>
    <path fill="${ink}" d="M74 310L109 223L121 226L90 319Z"/>
    <path d="M41 275H103L98 358Q67 370 47 358Z" fill="${teal}"/>
    <path d="M48 282H96M55 293L59 348" fill="none" stroke="${paper}" stroke-width="3"/>
    ${repeat(count, i => `<g transform="translate(${121 + (i % 3) * 2} ${383 - i * 11})">
      <path d="M0 0V-11L26-23H138V-12L113 0Z" fill="${white}" stroke-width="3"/>
      <path d="M3-10H114L137-22M113 0V-10" fill="none" stroke-width="2"/>
      <path d="M3-5H101M121-9L136-16" stroke-width="1.5" opacity=".8"/>
    </g>`)}
    ${inkPot(47, 382, red, -3)}${inkPot(98, 384, teal, 2)}
  </g>`
}

function parcel(x, y, w, height, id) {
  return `<g transform="translate(${x} ${y})" stroke-width="4">
    <path d="M0 0V-${height}L-23-${height + 14}H${w - 23}L${w}-${height}V0Z" fill="${kraft}"/>
    <path d="M-23-${height + 14}V-13L0 0V-${height}Z" fill="${ochre}"/>
    <path d="M0-${height}H${w}" stroke-width="3"/>
    <path d="M${w * .68} 0v-${height}l-24-14M${w * .68 + 7} 0v-${height}l-24-14" stroke-width="3"/>
    <path d="M-22 -${height / 2 + 11}L0 -${height / 2}H${w}" stroke-width="2" stroke="${ink}"/>
    ${id ? `<g transform="translate(10 -${height - 5}) rotate(-2)">
      <path d="M0 0H44V24H0Z" fill="${paper}" stroke-width="2"/>
      <text x="22" y="17" font-size="16" font-family="DM, sans-serif" font-weight="850" fill="${ink}" stroke="none" text-anchor="middle">#${id}</text></g>` : ''}
    <path d="M${w - 10}-6H${w - 23}M${w - 10}-10H${w - 23}" stroke-width="2"/>
  </g>`
}

function cat() {
  return `<g transform="translate(862 288)" stroke-width="4">
    <path d="M-58 7Q-45-37-4-37Q45-57 67-22Q82-4 61 10Q19 27-58 7Z" fill="${ink}"/>
    <path d="M28-31Q64-34 65-10Q68 5 41 6H7" stroke="${slate}" stroke-width="5" fill="none"/>
    <path d="M42 1Q79-8 69 29Q63 57 79 57Q91 56 91 42" stroke="${ink}" stroke-width="16" fill="none"/>
    <path d="M73 33Q70 58 86 55" stroke="${slate}" stroke-width="3" fill="none"/>
    <path d="M-88-22L-95-55L-68-41Q-53-48-33-42L-12-60L-10-24Q-6 5-43 9Q-82 14-88-22Z" fill="${ink}"/>
    <path d="M-87-44L-83-29L-75-36ZM-21-46L-20-33L-30-37Z" stroke="none" fill="${red}"/>
    <path d="M-82-17Q-75-10-67-18M-51-17Q-44-11-36-19" fill="none" stroke="${white}" stroke-width="3"/>
    <path d="M-63-13H-56L-59-8Z" stroke="none" fill="${red}"/>
    <path d="M-61-8Q-65-5-69-7M-59-8Q-55-5-51-7" fill="none" stroke="${white}" stroke-width="1.6"/>
    <path d="M-74-7L-101-12M-77-4L-98 0M-41-10L-21-17M-40-7L-15-9" stroke="${white}" stroke-width="1.8"/>
    <path d="M-22-5Q-20 6-48 12" stroke="${red}" stroke-width="6" fill="none"/>
    <circle cx="-24" cy="7" r="6" fill="${gold}" stroke-width="2"/>
    <path d="M-87 12Q-86 2-76 2Q-65 3-65 13Q-56 4-49 5Q-39 6-42 14Z" fill="${white}" stroke-width="3"/>
  </g>`
}

function bolt(x, y, r = 6) {
  return `<g transform="translate(${x} ${y}) rotate(-35)" stroke-width="2">
    <circle r="${r}" fill="${cream}"/><path d="M-${r * .62} 0H${r * .62}"/>
  </g>`
}

function wheel() {
  return `<g transform="translate(589 251)">
    <circle cx="-10" r="115" fill="none" stroke-width="21"/>
    <circle r="116" stroke-width="23" fill="none"/>
    <circle r="116" fill="none" stroke="${red}" stroke-width="14"/>
    <path d="M-112-28A116 116 0 0 1 36-110" fill="none" stroke-width="3" stroke="${cream}"/>
    <path d="M-46 107A116 116 0 0 0 108 41" fill="none" stroke-width="3" stroke="#9e2939"/>
    <g class="spokes">
      ${radial(7, 0, 0, `<path fill="${red}" stroke-width="4" d="M-11-18Q-2-29-8-69Q-12-99-27-105L5-109Q-3-99 4-68Q10-40 20-23Z"/>
        <path d="M-12-101Q-7-97-6-88L3-42" fill="none" stroke-width="2" stroke="${cream}"/>
        ${bolt(-12, -117, 4)}`)}
      <g transform="translate(43 53)">
        <circle r="13" fill="${ink}"/>
        <circle r="9" fill="${cream}" stroke-width="3"/>
      </g>
    </g>
    <circle r="31" fill="${red}" stroke-width="5"/>
    <circle r="19" fill="${cream}" stroke-width="4"/>
    <path d="M-7-11H6L13 0L6 11H-7L-13 0Z" fill="${slate}" stroke-width="3"/>
    <path d="M-8 2L-4-7H4" stroke="${white}" fill="none" stroke-width="2"/>
  </g>`
}

function pressBody() {
  return `<g stroke-width="5">
    <ellipse cx="474" cy="388" rx="232" ry="12" stroke="none" fill="${ink}"/>
    <path d="M279 366H666L693 388H267Z" fill="${slate}"/>
    <path d="M283 361H658V379H283Z" fill="${ink}"/>
    <path d="M306 359Q350 348 379 287L428 220H568Q630 221 648 329L661 358Z" fill="${ink}"/>
    <path d="M393 336Q434 235 488 235L471 334Z" fill="${paper}"/>
    <path d="M348 349L403 275L427 280L382 347Z" fill="url(#gleam)" stroke="none"/>
    <path d="M323 358Q345 345 365 318M436 309L424 336" stroke="${paper}" fill="none" stroke-width="3"/>
    <path d="M303 365H493M318 372H462" stroke="${kraft}" stroke-width="3"/>
    ${bolt(306, 384)}${bolt(475, 384)}${bolt(658, 384)}
    <path d="M418 254L369 101L514 83L562 201L588 249L452 276Z" fill="${slate}"/>
    <path d="M470 117L500 103Q519 143 533 193L500 214Z" fill="${ink}"/>
    <path d="M464 117L493 221M484 219L455 125" fill="none" stroke="${cream}" stroke-width="3"/>
    <path d="M513 177L492 112Q515 101 517 122L532 172" fill="${red}"/>
    <path d="M442 122L423 97L437 69L459 124Z" fill="${ink}"/>
    <path d="M389 74L402 146H421L404 67Z" fill="${slate}"/>
    <g transform="translate(416 90) rotate(-8)">
      <path d="M-104-6V8A104 26 0 0 0 104 8V-6Z" fill="${ink}"/>
      <ellipse cy="-6" rx="105" ry="29" fill="${paper}"/>
      <ellipse cy="-6" rx="99" ry="24" fill="${red}" stroke-width="3"/>
      <ellipse cy="-6" rx="84" ry="18" fill="url(#dots)" opacity=".55" stroke="none"/>
      <path d="M-78-11Q-41-24 13-21M46 9Q75 8 88-3" stroke="${white}" fill="none" stroke-width="3"/>
      <path d="M-91 14Q-41 31 16 24" stroke="${cream}" stroke-width="2" fill="none"/>
    </g>
    <path d="M320 137L450 122L489 243L349 267Z" fill="${ink}"/>
    <path d="M331 150L440 135L462 221L354 238Z" fill="${paper}"/>
    <path d="M342 160L433 146L455 214L362 228Z" fill="url(#etch)"/>
    <path d="M303 141L318 145L347 248L329 261Z" fill="${slate}"/>
    <path d="M447 131L463 127L496 236L476 232Z" fill="${slate}"/>
    <g class="rollers">
      ${repeat(2, i => `<g transform="translate(${310 + i * 7} ${146 + i * 24}) rotate(-7)">
        <path d="M-11-3H167V4H-11Z" fill="${cream}" stroke-width="3"/>
        <rect x="11" y="-10" width="130" height="22" rx="6" fill="${i ? red : slate}" stroke-width="4"/>
        <path d="M16-5H113" stroke="${white}" stroke-width="3"/>
        <path d="M17 7H139" stroke="${ink}" stroke-width="4"/>
        ${bolt(0, 0, 8)}${bolt(156, 0, 8)}
      </g>`)}
    </g>
    <path d="M466 135L550 92L579 93" fill="none" stroke-width="9"/>
    <path d="M547 88L558 82H594Q604 89 596 104H561L546 97Z" fill="${red}"/>
    <path d="M560 87H587" stroke="${white}" stroke-width="3"/>
    <circle cx="502" cy="113" r="9" fill="${ink}"/>${bolt(502,113)}
    <path d="M334 248L459 217L493 239L514 283L384 312L340 307Z" fill="${ink}"/>
    <path d="M399 260L482 244L496 272L413 284Z" fill="url(#gleam)" stroke="none"/>
    <path d="M414 305L437 303L423 362H408Z" fill="${slate}"/>
    <path d="M328 291L322 340L313 346L311 372L298 374L291 337L313 284Z" fill="${ink}"/>
    <path d="M303 340L312 319M329 311L316 367" stroke="${paper}" stroke-width="3"/>
  </g>`
}

function platen(art) {
  return `<g class="platen" stroke-width="5">
    <path d="M225 214L369 195L422 267L418 280L275 301L225 228Z" fill="${slate}"/>
    <path d="M225 214L366 195L422 267L274 285Z" fill="${ink}"/>
    <path d="M238 218L357 202L403 262L280 278Z" fill="${paper}"/>
    ${art ? `<g transform="matrix(.86 -.111 .201 .319 249 221)">${face(art)}</g>` : ''}
    <path d="M228 222L273 282V297M282 291L412 274" fill="none" stroke="${cream}" stroke-width="3"/>
    <path d="M257 274L257 293L278 303L300 300L299 281L274 284Z" fill="${ink}"/>
    <path d="M313 224L330 220M365 220L373 232M280 262L292 260" stroke="${ink}" stroke-width="3"/>
    <path d="M255 235L237 193L248 183L255 186L268 219L271 237Z" fill="${red}"/>
    <path d="M277 299L397 279L417 290L404 305L280 321Z" fill="${ink}"/>
    <path d="M270 311L385 295L391 317L275 333Z" fill="${cream}"/>
    <path d="M291 317L370 306" stroke-width="3"/>
    ${bolt(282, 321)}${bolt(380, 308)}
    <path d="M412 267L458 253L475 260L468 278L421 297L405 295Z" fill="${red}"/>
    ${bolt(422, 281, 10)}${bolt(459, 265, 8)}
  </g>`
}

function counter(sheetCount) {
  return `<g transform="translate(167 ${357 - sheetCount / 100 * 11}) rotate(-5)" stroke-width="3">
    <path d="M-35 33L-7 0H35L6 33Z" fill="${ink}"/>
    <path d="M-31-7H33V28H-31Z" fill="${cream}"/>
    <text x="1" y="19" font-family="DM, sans-serif" fill="${ink}" font-size="24" font-weight="950" stroke="none" text-anchor="middle">${sheetCount}</text>
  </g>`
}

function stampedProof(art) {
  return `<g class="hand-off" transform="translate(251 241)" opacity="0" aria-hidden="true">
    <g class="proof">
      <path d="M5 7H126V178H5Z" fill="${ink}" opacity=".28" stroke="none"/>
      <path d="M0 0H120V170H0Z" fill="${white}" stroke-width="4"/>${face(art)}
      <g transform="translate(107 140)">
        <g class="seal">
          <circle r="30" fill="${paper}" stroke-width="4"/>
          <circle r="24" fill="${red}" stroke="none"/>
          <path d="M-12 0l8 9l17-19" stroke="${white}" stroke-width="6" fill="none"/>
        </g>
      </g>
    </g>
  </g>`
}

export function studio(shop, moving) {
  const proofs = [...shop.jobs].reverse().filter(j => j.stage !== 'passed' && j.at <= shop.at).slice(0, 3).reverse()
  const shipped = shop.jobs.filter(job => job.stage === 'sent').sort((a, b) => b.shipped - a.shipped)
  const latest = findJob(shop, shop.latest)
  const active = latest && shop.at === shop.lastPull
  return `<svg viewBox="0 0 1000 480" class="studio ${active && moving ? 'printing' : ''}"
      role="img" aria-label="Letterpress with ${shop.stock} sheets. Latest proofs include ${proofs.at(-1)?.name}."
      fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    ${patterns()}
    <path d="M264 142H351M248 175H293M273 144V171M30 71H50M2 91H22M37 33H73M545 45H612M565 67H623M598 47V66M715 209H774M753 222V209M937 226H989M950 240V226M252 337H281" stroke="#eac792" stroke-width="4"/>
    ${windowView()}${lamp()}
    <path d="M624 17Q812 81 991 15" stroke-width="4"/>
    <circle cx="624" cy="17" r="6" fill="${ink}"/><circle cx="991" cy="15" r="6" fill="${ink}"/>
    ${proofs.map((job, i) => card(job.art, [673, 767, 863][i], [31, 48, 47][i], [8, 1, -8][i], .706)).join('')}
    ${bench()}
    ${supplies(shop.stock)}
    ${counter(shop.stock)}
    ${parcel(771, 384, 185, 41, shipped[1]?.id)}
    ${parcel(787, 343, 153, 37, shipped[0]?.id)}
    ${cat()}
    ${pressBody()}
    ${platen(active ? latest.art : null)}
    ${wheel()}
    ${active && moving ? stampedProof(latest.art) : ''}
    ${star(558, 32, 13, red)}${star(295, 154, 10, red)}
    ${star(735, 251, 15, red)}${star(965, 207, 11, red)}
    ${shop.lease ? `<g transform="translate(541 203) rotate(-13)" stroke-width="6">
      <path d="M0 0H85V73H0Z" fill="${gold}"/><path d="M42 14V40M42 53V54" stroke-width="10"/>
    </g>` : ''}
  </svg>`
}

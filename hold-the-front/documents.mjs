import { ensure, routes } from './policy.mjs';
import { hash } from './audit.mjs';

export const story = [
  'Port Alder’s last train will leave at 23:40 on festival night, giving lantern makers a ride home after the final procession.',
  'The service returns after eight quiet autumns. Brass bands will play on the viaduct platform as the first carriages come in.'
];

let source;
async function train() {
  if (source) return source;
  const url = new URL('./art/night-train.png', import.meta.url);
  const bytes = new Uint8Array(await (await fetch(url, { mode: 'same-origin', credentials: 'omit' })).arrayBuffer());
  ensure(await hash(bytes) === 'da0f5a23aa4d1e650ee5b4287ceaada5c8e187f83a9ad3ddad6a30351b09ab6c',
    'The illustration could not be verified.');
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.slice(i, i + 8192));
  source = 'data:image/png;base64,' + btoa(raw);
  return source;
}

const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function lines(text, size, y, width = 64) {
  const words = text.split(' ');
  const rows = [''];
  for (const word of words) {
    if (rows.at(-1).length + word.length + 1 > width) rows.push('');
    rows[rows.length - 1] = (rows.at(-1) + ' ' + word).trim();
  }
  return rows.map((row, i) => `<text x="54" y="${y + i * size * 1.4}" font-size="${size}">${escape(row)}</text>`).join('');
}

// These are downloadable, self-contained files. Only an authorized press
// plate or licensed handoff can include the full artwork.
export async function makeDocument({ input, outcome, n, run, signals }) {
  if (!outcome.artifact) return null;
  const execute = outcome.route === 'execute';
  const illustration = execute && input.desk !== 'delivery';
  const height = illustration ? 1090 : 780;
  let content = '';
  if (illustration) {
    const front = input.desk === 'front';
    const note = front ? input.copies.toLocaleString('en-US') + ' copies' :
      'G-71 · ' + input.destination + ' · release ' + input.grant.release + ' to ' + input.grant.expiry;
    content = `<text x="54" y="243" font-family="Georgia, serif" font-weight="700" font-size="75">${input.item}</text>
      <image x="54" y="282" width="852" height="350" href="${await train()}"/>
      <text x="54" y="680" font-size="24">Illustration by the Bellwether picture desk</text>
      <g font-family="Georgia, serif">${lines(front ? story.join(' ') :
        'For the named outlet only. Include the illustration credit in full. Additional syndication needs a new grant.', 26, 743, 66)}</g>
      <text x="54" y="965" font-weight="bold" font-size="24">${escape(note)}</text>`;
  } else {
    const body = execute ? input.subscriber + ' · ' + input.route + ' · Lantern edition' : input.action;
    const message = outcome.question || (execute ?
      'Queue one replacement copy for the missed stop. A desk operator may withdraw this ticket before dispatch.' :
      outcome.reason + ' Review the evidence before taking another action.');
    content = `<text x="54" y="230" font-weight="bold" font-size="36">${escape(body)}</text>
      ${lines(message, 31, 307, 50)}
      ${lines('Evidence required', 23, 506)}
      ${lines(signals.basis, 23, 549, 68)}
      <text x="54" y="657" font-size="22" font-weight="bold">${escape(execute ? 'Local dispatch queue' : 'Original action held')}</text>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 ${height}">
    <title>${escape(outcome.artifact)}</title><rect width="960" height="${height}" fill="#faf4e5"/>
    <g fill="#191a16" font-family="Arial, sans-serif">
      <text x="54" y="91" font-family="Georgia, serif" font-weight="bold" font-size="52">The Bellwether</text>
      <text x="905" y="88" text-anchor="end" fill="#b52b18" font-size="27" font-weight="bold">${escape(outcome.artifact)}</text>
      <path d="M54 120h852m-852 6h852M54 ${height - 81}h852" fill="none" stroke="#181813" stroke-width="2"/>
      ${content}
      <text x="54" y="${height - 38}" font-size="22">Fictional edition · Local sample</text>
      <text x="904" y="${height - 38}" font-size="22" text-anchor="end">Run ${run} · ${routes[outcome.route]} #${n} · ${input.clock}</text>
    </g></svg>`;
}

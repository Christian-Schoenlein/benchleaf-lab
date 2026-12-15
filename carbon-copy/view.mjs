import { icon, circle } from './icons.mjs';
import { measure, fileById, simulate, simulateUndo } from './model.mjs';
import { lateOrder, withoutLateOrder } from './sample.mjs';

export const count = (n, term) =>
  n + ' ' + (n === 1 ? term : term.endsWith('copy') ? term.slice(0, -1) + 'ies' : term + 's');
export const bytes = n => n.toLocaleString('en-US') + ' B';
const size = n => n >= 1e6 ? (n / 1e6).toFixed(2) + ' MB' : n ? Math.round(n / 1000) + ' KB' : '0 B';
const exactSize = n => `<span title="${bytes(n)}">${size(n)}</span>`;
const name = id => id + '.jpg';
const imageURLs = new Map();

function picture(file, decorative = false) {
  // Always display the archive or its undo source, never refetch a deleted file.
  if (!imageURLs.has(file.sha)) {
    const source = file.blob instanceof Blob ? file.blob : new Blob([file.blob], { type: 'image/jpeg' });
    imageURLs.set(file.sha, URL.createObjectURL(source));
  }
  return `<img alt="${decorative ? '' : file.alt}" src="${imageURLs.get(file.sha)}" draggable="false">`;
}

function button(action, label, style = '', props = '') {
  return `<button type="button" class="${style}" data-action="${action}" ${props}>${label}</button>`;
}

function examine(id, content, style = '') {
  return button('compare', content, style,
    `data-id="${id}" aria-label="Compare ${name(id)} with its delivery" aria-haspopup="dialog"`);
}

function tag(link, danger, relinked, projected) {
  const cover = link.kind === 'cover';
  const label = danger && projected ? cover ? 'Cover missing' : link.quantity + ' on hold'
    : cover ? relinked ? 'New cover link' : 'Gallery cover' : count(link.quantity, 'print');
  return `<span class="ink-note${danger ? ' risk' : ''}">${icon(cover ? 'gallery' : 'print', 16)}
    ${label}${danger ? circle() : ''}</span>`;
}

export function displayPlan({ snapshot, intent }) {
  if (snapshot.receipt) {
    const original = simulateUndo(snapshot);
    original.revision = snapshot.revision - 1;
    return simulate(original, snapshot.receipt.request);
  }
  return simulate(snapshot, intent);
}

function printCard({ proof, master, exact }, context) {
  const { plan, screen, after } = context;
  const reviewing = screen === 'review';
  const change = reviewing || screen === 'saved';
  const selected = change && plan.request.ids.includes(proof.id);
  const showingMaster = after && selected;
  const top = showingMaster ? master : proof;
  const stacked = !showingMaster || !selected;
  const effects = plan.effects.filter(({ link }) => link.target === proof.id);
  const effect = effects.find(({ status }) => status === 'broken') || effects[0];
  const risk = change && effect?.status === 'broken';
  const note = effect ? tag(effect.link, risk, change && effect.status === 'relinked' && after, after) : '';
  const reviewLabel = exact ? 'Exact copy' : 'Earlier edit';
  const label = !change ? '2 files' : !after ? reviewLabel : selected ? 'Delivery only' : 'Both kept';
  const select = reviewing && !after ?
    button('toggle', icon('check', 17), 'pick',
      `data-id="${proof.id}" aria-pressed="${selected}" aria-label="Mark ${name(proof.id)} for deletion"`) : '';
  const print = `<span class="negative${risk && after ? ' lost' : ''}">${picture(top)}${note}</span>
    <span class="print-name"><strong>${name(top.id)}</strong>${icon('compare', 18)}</span>
    <span class="print-info"><span>${label}</span>${exactSize(top.size)}</span>`;
  return `<li class="print${stacked ? ' stack' : ''}${selected ? ' selected' : ''}">
    ${examine(proof.id, print, 'open-print')}${select}
  </li>`;
}

function board(context) {
  const { plan, screen, after, snapshot } = context;
  const n = plan.picked.length;
  const switching = screen === 'review' || screen === 'saved';
  const caption = screen === 'review' ?
    after ? count(plan.after.files.length, 'file') + ' would remain' : count(n, 'proof') + ' marked for deletion' :
    screen === 'saved' ? after ? 'Current archive' : 'Before deletion' : 'Current archive';
  const total = after && switching ? plan.after.files.length : snapshot.files.length;
  const tabs = switching ? `<div class="switch" role="group" aria-label="Contact sheet view">
    ${button('before', 'Before', '', `aria-pressed="${!after}"`)}
    ${button('after', screen === 'saved' ? 'Now' : 'After', '', `aria-pressed="${after}"`)}
  </div>` : '';
  return `<div class="board-title">
    <div><h1 id="galleryTitle">North Coast</h1><p>${caption}</p></div>${tabs}
    </div>
    <ul class="sheet">${plan.pairs.map(pair => printCard(pair, context)).join('')}</ul>
    <div class="footnote"><span>${icon('files', 17)}
      ${switching && !after ? 'Select a photo to compare versions' : count(total, 'file') + ' across six captures'}</span>
      ${screen === 'review' && !after ?
        button(n === plan.pairs.length ? 'clear' : 'all', n === plan.pairs.length ? 'Clear selection' : 'Select all', 'line-action') : ''}
    </div>`;
}

function tableRow(title, a, b, same = false) {
  return `<tr><th scope="row">${title}</th><td>${a}</td>
    <td class="symbol">${icon(same ? 'equal' : 'arrow', 15)}</td><td>${b}</td></tr>`;
}

function table(a, b, rows) {
  return `<table class="metrics"><thead><tr><th scope="col">Archive</th><th scope="col">${a}</th>
    <th aria-label="Change"></th><th scope="col">${b}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function storage(context) {
  const { plan, snapshot, screen } = context;
  const saved = screen === 'saved';
  const before = measure(saved ? plan.after : plan.before);
  const after = measure(saved ? snapshot : plan.after);
  const net = measure(plan.before).payload - after.payload;
  const rows = tableRow('Files', before.count, after.count, saved) +
    tableRow('Active photos', exactSize(before.active), exactSize(after.active), saved) +
    tableRow('Held for undo', exactSize(before.held), exactSize(after.held), saved);
  return table(saved ? 'Forecast' : 'Before', saved ? 'Actual' : 'After', rows) +
    button('storage', `<span>Net reduction ${icon('info', 17)}</span><strong>${exactSize(net)}</strong>`,
      'reduction', 'aria-haspopup="dialog"');
}

function jobText({ link, status, next }, saved) {
  if (link.kind === 'cover') {
    if (status === 'broken') return 'Gallery would lose its cover';
    if (status === 'relinked') return (saved ? 'Cover now uses ' : 'Relink cover to ') + name(next.target);
    return 'Cover stays on ' + name(next.target);
  }
  return count(link.quantity, 'print') + (status === 'broken' ? ' would go on hold' : ' from ' + name(next.target));
}

function jobRow(effect, context) {
  const { link, status } = effect;
  const file = fileById(context.plan.before.files, link.target);
  return button('job', `${picture(file, true)}
    <span><strong>${link.client}</strong><span>${jobText(effect, context.screen === 'saved')}</span></span>${icon('next', 16)}`,
    'job ' + status, `data-id="${link.id}" aria-haspopup="dialog"`);
}

function jobs(context) {
  const { plan } = context;
  const n = plan.issues.length;
  const label = n ? count(n, 'client job') + ' at risk' : count(plan.effects.length, 'client job') + ' protected';
  return `<section class="jobs${n ? ' risky' : ''}">
    <h3>${icon(n ? 'warn' : 'okay', 21)}${label}</h3>
    ${plan.effects.map(effect => jobRow(effect, context)).join('')}
  </section>`;
}

function solution(plan) {
  const retain = plan.issues.filter(({ link }) => link.kind === 'print');
  const reassign = plan.issues.some(({ link }) =>
    link.kind === 'cover' && !retain.some(job => job.link.target === link.target));
  const parts = [];
  if (reassign) parts.push('point the gallery at an identical file');
  if (retain.length) parts.push('keep ' + retain.map(({ link }) => name(link.target)).join(' and '));
  const sentence = parts.join(' and ');
  return sentence[0].toUpperCase() + sentence.slice(1) + '.';
}

function title(text, shape) {
  return `<h2 id="reviewTitle" tabindex="-1">${shape ? icon(shape, 24) : ''}${text}</h2>`;
}

function testSwitch(context) {
  const { snapshot, plan, test } = context;
  if (fileById(snapshot.links, 'rush')) return '';
  const extra = lateOrder(plan);
  const label = test ? 'Approval adds 2 prints of ' + name(extra.target) + '.' : 'Add a print order during cleanup.';
  return button('test',
    `<span><strong>Test a late order</strong><small>${label}</small></span><i></i>`,
    'test', `role="switch" aria-checked="${test}"`);
}

const cancel = () => button('cancel', 'Cancel', 'secondary');

function review(context) {
  const { plan, test } = context;
  let next;
  if (plan.issues.length) {
    next = `<p class="explain">${solution(plan)}</p>
      <div class="actions">${button('protect', icon('shield') + 'Protect client jobs', 'primary protect')}${cancel()}</div>`;
  } else if (plan.ready) {
    next = `${testSwitch(context)}
      <div class="actions">${button('approve', icon('trash',19) + 'Approve &amp; delete ' + plan.picked.length, 'primary')}${cancel()}</div>`;
  } else {
    next = `<p class="explain">Check a proof to include it in the cleanup.</p>
      <div class="actions">${button('all', 'Select all proofs', 'primary')}${cancel()}</div>`;
  }
  return title('Deletion preview') + storage(context) + jobs(context) +
    `<div class="decision">${next}
      ${button('storage', icon('undo', 15) + 'Undo stays available after reload', 'undo-note')}
    </div>`;
}

function saved(context) {
  const { plan } = context;
  const n = plan.picked.length;
  const relinked = plan.effects.find(e => e.status === 'relinked');
  const undoLink = relinked ? ' and return the cover to ' + name(relinked.link.target) : '';
  return title('Deleted ' + count(n, 'proof'), 'okay') + storage(context) + jobs(context) +
    `<div class="decision">
      <p class="explain">Undo will bring back all ${plan.before.files.length} files${undoLink}. It works after a reload.</p>
      ${button('undo', icon('undo', 19) + 'Undo deletion', 'primary')}
      ${button('archive', 'Inspect the archive', 'text-action')}
    </div>`;
}

function caught(context) {
  const { snapshot } = context;
  const rush = fileById(snapshot.links, 'rush');
  const file = fileById(snapshot.files, rush.target);
  const forecast = simulate({ ...snapshot, links: snapshot.links.filter(link => link.id !== 'rush') }, rush.request);
  const rows = tableRow('Deleted files', forecast.picked.length, 0) +
    tableRow('Orders at risk', 0, '1 caught') + tableRow('Net reduction', exactSize(forecast.saved), '0 B');
  return title('Deletion stopped', 'stop') +
    `<p class="lede">A new print order arrived after review. Deleting its proof would have put two prints on hold.</p>
    ${table('Forecast', 'Actual', rows)}
    <div class="jobs risky"><h3>${icon('warn',21)}New order #${rush.ticket}</h3>
      ${examine(file.id, `${picture(file, true)}<span><strong>${rush.client}</strong><span>2 prints of ${name(rush.target)}</span></span>${icon('next',16)}`, 'job')}
    </div>
    <p class="explain">The final link check reversed the entire batch. All ${snapshot.files.length} files passed verification. The order stays.</p>
    <div class="decision">
      <div class="actions">${button('protect', icon('shield',19) + 'Keep proof &amp; review', 'primary')}${cancel()}</div>
      ${button('archive', 'Inspect the archive', 'text-action')}
    </div>`;
}

function idle({ snapshot, screen, prior }) {
  const restored = screen === 'restored';
  const message = restored ? 'Restored ' + count(prior.receipt.removed.length, 'proof') : 'Cleanup canceled';
  const explanation = restored ?
    'Original names and client links are back. Every image matches its original SHA-256.' :
    'No proofs were deleted. The archive and its client links are unchanged.';
  const { files, links } = prior || snapshot;
  const rows = tableRow('Files', files.length, snapshot.files.length, !restored)
    + tableRow('Client links', links.length, snapshot.links.length, true);
  return title(message, 'okay') + `<p class="lede">${explanation}</p>` +
    table('Before', 'Now', rows) +
    `<div class="decision">
    ${fileById(snapshot.links, 'rush') ? `<p class="explain">Test order #219 is still linked. You can remove it in the archive.</p>` : ''}
    ${button('restart', 'Review proofs again', 'primary')}
    ${button('archive', 'Inspect the archive', 'text-action')}</div>`;
}

export function present(context) {
  const { plan, screen } = context;
  const reviewBody = { review, saved, caught, cancelled: idle, restored: idle }[screen](context);
  const summary = screen === 'review' ?
    [plan.issues.length ? count(plan.issues.length, 'client job') + ' at risk' : 'No broken links',
      count(plan.picked.length, 'deletion') + ' · ' + size(plan.saved) + ' net reduction'] :
    {
      saved: ['Deleted ' + count(plan.picked.length, 'proof'), 'All client links intact'],
      caught: ['Deletion stopped', 'New order caught · 0 deletions'],
      cancelled: ['Cleanup canceled', '0 deletions'],
      restored: ['Proofs restored', 'File contents verified']
    }[screen];
  const barLabel = screen === 'review' ? 'Review plan' : screen === 'saved' ? 'View &amp; undo' : 'Details';
  return {
    tools: button('archive', icon('archive',19) + '<span>Archive</span>', 'nav-button', 'aria-label="Archive" aria-haspopup="dialog"')
      + button('guide', icon('guide',19) + '<span>Guide</span>', 'nav-button', 'aria-label="Guide" aria-haspopup="dialog"'),
    board: board(context),
    review: button('back', icon('back',17) + 'Contact sheet', 'back')
      + (context.notice ? `<p class="notice">${context.notice}</p>` : '') + reviewBody,
    mobile: button('panel', `<span><strong>${summary[0]}</strong><small>${summary[1]}</small></span>
      <span class="bar-cta">${barLabel}</span>`, 'bar', 'aria-haspopup="dialog"'),
    status: summary.join('. ')
  };
}

function heading(label) {
  return `<div class="dialog-title"><h2 id="detailTitle">${label}</h2>
    ${button('close', icon('close'), 'cross', 'aria-label="Close" autofocus')}</div>`;
}

function detailData(label, value) {
  return `<div class="detail-data"><span>${label}</span><strong>${value}</strong></div>`;
}

function storageDialog({ plan }) {
  const start = measure(plan.before);
  const end = measure(plan.after);
  const exact = plan.picked.filter(p => p.exact).length;
  return heading('Where the bytes go') + `<div class="dialog-body prose">
    <p>Net reduction counts image bytes removed from the local sample database. It includes the cost of undo.</p>
    <div class="data">
      ${detailData('Original photo data', bytes(start.active))}
      ${detailData('Remaining photos', bytes(end.active))}
      ${detailData('Held for undo', bytes(end.held))}
      ${detailData('Net reduction', bytes(plan.saved))}
    </div>
    <h3>How undo works</h3>
    <p>${exact ? count(exact, 'exact copy') + ' can be rebuilt from matching deliveries.' : 'No selected file has an exact match.'}
      Different versions need their full image bytes in the undo journal. Undo restores the original names and client links.</p>
    <p class="muted">These are logical JPEG sizes. Browser storage overhead and caching can change the physical space used. Clearing site data removes the local archive and its undo journal.</p>
  </div>`;
}

function archiveDialog({ snapshot }) {
  const stats = measure(snapshot);
  const rows = [...snapshot.files].sort((a,b) => a.capture - b.capture || a.id.length - b.id.length);
  const rush = fileById(snapshot.links, 'rush');
  const linked = snapshot.links.map(link =>
    detailData(link.client + (link.kind === 'cover' ? ' · cover' : ' · #' + link.ticket), name(link.target))).join('');
  return heading('Local archive') + `<div class="dialog-body prose">
    <p class="muted">This sample lives in your browser. Carbon Copy never reads your photo library.</p>
    <h3>Current client links</h3>
    <div class="data">${linked}</div>
    ${rush && !snapshot.receipt ? `<p>Withdrawing order #219 removes two test prints. Client links drop from ${snapshot.links.length} to ${withoutLateOrder(snapshot).links.length}. All files stay in place.</p>
      ${button('withdraw', 'Withdraw test order #219', 'line-action')}` : ''}
    <h3>${stats.count} active files · ${size(stats.active)}</h3>
    <p class="muted">SHA-256 verified against the sample. The first 12 characters are shown.</p>
    ${rows.map(file => `<div class="inventory-row">${picture(file,true)}
      <span><strong>${name(file.id)}</strong><small>${file.sha.slice(0,12)}</small></span>
      <span>${bytes(file.size)}</span></div>`).join('')}
    ${snapshot.receipt ? `<h3>Undo journal · ${size(stats.held)}</h3>
      ${snapshot.receipt.removed.map(({ file, source }) =>
        detailData(name(file.id), source ? 'From ' + name(source) : bytes(file.size))).join('')}` : ''}
  </div>`;
}

function guideDialog() {
  return heading('Using Carbon Copy') + `<div class="dialog-body prose">
    <p>A photographer’s cleanup assistant for a fictional collection. Only the sample archive in this browser changes.</p>
    <h3>Review the contact sheet</h3>
    <p>The scanner finds matching JPEGs and older edits of the same capture. Select a photo to compare it with its approved delivery. Uncheck any proof you want to keep.</p>
    <h3>Protect client jobs</h3>
    <p>A gallery can switch to a byte-identical image. A print ticket must keep its original proof. Protecting jobs adjusts the plan. Only your approval runs it.</p>
    <h3>Test a late order</h3>
    <p>After protecting jobs, switch on <strong>Test a late order</strong> before approving. A new sample order arrives between review and deletion. Watch the final link check catch it.</p>
    <h3>Undo a deletion</h3>
    <p>You can close this tab and come back. Undo restores verified image bytes and links. After undo, withdraw the test order in Archive to replay the original scenario.</p>
  </div>`;
}

function compareDialog({ plan, screen }, id) {
  const { proof, master, exact } = plan.pairs.find(pair => pair.proof.id === id);
  const picked = plan.request.ids.includes(id);
  const removed = screen === 'saved' && picked;
  const uses = plan.effects.filter(({ link }) => link.target === id);
  const client = uses.map(({ link }) =>
    `<p>${link.kind === 'cover' ? 'Gallery cover for ' + link.client :
      link.client + ' ordered ' + count(link.quantity, 'print') + ' from this proof (#' + link.ticket + ').'}</p>`).join('');
  return heading('Compare versions') + `<div class="dialog-body compare-body">
    <div class="wipe">${picture(master)}
      <div class="wipe-proof">${picture(proof, true)}</div>
      <span class="wipe-label">${removed ? 'Undo source' : 'Proof'}</span><span class="wipe-label right">Delivery</span>
      <i>${icon('more',22)}</i>
      <input type="range" min="0" max="100" value="50" aria-label="Reveal more of the proof">
    </div>
    <div class="comparison">${[proof, master].map(f => `<div><strong>${name(f.id)}</strong><span>${bytes(f.size)}</span>
        <span>SHA-256 · ${f.sha.slice(0,12)}</span></div>`).join('')}</div>
    <div class="comparison-note">
      <strong>${exact ? 'Same image, identical bytes' : 'Different edits of the same capture'}</strong>
      ${client}
      ${removed ? '<p>The deleted version is shown from its undo source.</p>' : ''}
    </div>
    ${screen === 'review' ? button('toggle', picked ? 'Keep this proof' : 'Mark for deletion', 'primary', 'data-id="' + id + '"') : ''}
  </div>`;
}

function jobDialog({ plan, screen, snapshot }, id) {
  const { link, next, status } = plan.effects.find(effect => effect.link.id === id);
  const saved = screen === 'saved';
  const cover = link.kind === 'cover';
  const broken = status === 'broken';
  const prior = fileById(plan.before.files, link.target);
  const destination = fileById(saved ? snapshot.files : plan.after.files, next.target);
  const itemCount = cover ? 1 : link.quantity;
  const subtitle = cover ? 'Client gallery cover' : 'Order #' + link.ticket + ' · ' + count(itemCount, 'print');
  const stateLabel = cover ? 'Missing cover' : 'On hold';
  const image = (label, file) => `<div><strong>${label}</strong>
    <div class="job-image${file ? '' : ' empty'}${itemCount > 1 ? ' lab' : ''}">
      ${file ? picture(file, true).repeat(itemCount) : icon(cover ? 'gallery' : 'print', 36)}
    </div>
    <span>${file ? name(file.id) : stateLabel}</span></div>`;
  const copy = cover ?
    'Cove.jpg matches Cove-copy.jpg byte for byte. The gallery can switch files without changing the cover image.' :
    'The lab ticket names ' + name(link.target) + '. Only that proof can fill this order.';
  const fix = broken ? button(cover ? 'use-twin' : 'keep-job',
    cover ? 'Use the identical delivery' : 'Keep ' + name(link.target), 'primary', 'data-id="' + id + '"') : '';
  return heading(link.client) + `<div class="dialog-body prose">
    <h3 class="subtitle">${subtitle}</h3>
    <div class="job-diff">${image('Before', prior)}${image(saved ? 'Now' : 'After cleanup', destination)}</div>
    <p>${copy}</p>
    ${fix}
  </div>`;
}

export function details(action, context, id) {
  const dialogs = { storage: storageDialog, guide: guideDialog, archive: archiveDialog, compare: compareDialog, job: jobDialog };
  return dialogs[action](context, id);
}

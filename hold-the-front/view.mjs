import { controls, desks, routes, times } from './policy.mjs';
import { icon, marker, pencil, stamp } from './graphics.mjs';
import { story } from './documents.mjs';

export const button = (action, text, cls = '', attrs = '') =>
  `<button type="button" class="${cls}" data-action="${action}" ${attrs}>${text}</button>`;

function edition(desk, row) {
  const { input } = row;
  const picture = desk === 'rights';
  const delivery = desk === 'delivery';
  const mark = ({
    execute: 'ok', ask: picture ? 'rights' : 'source', defer: 'rights', refuse: 'hold', escalate: 'hold'
  })[row.outcome.route];
  const deck = delivery ? 'Last departure at <span>23:40</span> this Friday' : picture ?
    `For ${input.destination} · <span>${input.grant?.id || 'No grant'}${marker()}</span>${pencil(mark)}` :
    `Last departure at <span>23:40${marker()}</span> this Friday${pencil(mark)}`;
  const grant = input.grant;
  const caption = picture ?
    `<div class="rights-slip">
      <strong>Illustration by the Bellwether picture desk</strong>
      <span>${grant ? 'Licensed to ' + grant.outlet + ' from ' + grant.release + ' until ' + grant.expiry : 'The grant is missing from this file.'}</span>
      <em>Reproduction requires a current grant naming the recipient.</em>
    </div>` :
    `<div class="story">${story.map(p => '<p>' + p + '</p>').join('')}</div>`;
  return `<article class="paper ${desk}">
    <div class="masthead">The Bellwether</div>
    <div class="issue"><span>No. 417</span><i>Port Alder</i><span>${picture ? 'Picture desk' : 'Lantern edition'}</span></div>
    <h2>${picture ? 'Train No. 17' : 'Night train returns'}</h2>
    <div class="deck">${deck}</div>
    <img class="engraving" alt="An engraved steam train crosses a viaduct against a vermilion sun" src="./art/night-train.png">
    ${caption}
    ${delivery ? `<div class="wrap"><div><span>Carrier copy</span><b>Reader K-417</b></div>
      <div class="postmark">${pencil('route')}<i></i></div></div>` : ''}
  </article>`;
}

function options(desk, settings, locked) {
  const timeFields = Object.fromEntries(times.map(time => [time, time]));
  return `<div class="inputs">${[...controls[desk], ['clock','Desk clock',timeFields]].map(([key,name,labels]) =>
    `<div class="field"><span>${name}</span><div class="choices" role="group" aria-label="${name}">
      ${Object.entries(labels).map(([v,label]) =>
        button('choose',label,'',`data-key="${key}" data-value="${v}" aria-pressed="${v === settings[key]}" ${locked ? 'disabled' : ''}`)
      ).join('')}
    </div></div>`).join('')}</div>`;
}

function evidenceTitle({ input, signals }) {
  if (input.desk === 'front') {
    if (signals.conflict) return 'Station desk disputes the report';
    return input.reports.length + ' reports, ' + signals.credits +
      (signals.credits === 1 ? ' independent source' : ' independent sources');
  }
  if (input.desk === 'rights') return input.grant ? 'Grant G-71 · ' + input.grant.release + ' to ' + input.grant.expiry : 'Grant missing';
  return input.subscriber + ' · ' + input.route;
}

function score({ confidence, risk }) {
  return `<span class="score"><small>Confidence</small><b>${confidence}%</b></span>
    <span class="score"><small>Risk</small><b>${risk}<span>/10</span></b></span>`;
}

function pair(label, text) {
  return `<div class="pair"><span>${label}</span><span>${text}</span></div>`;
}

function nextAction(row) {
  return {
    ask: 'Draft a question', defer: 'Place on hold', escalate: 'Create referral', refuse: 'Record refusal',
    execute: { front: 'Prepare press plate', rights: 'Prepare licensed copy', delivery: 'Queue replacement' }[row.input.desk]
  }[row.outcome.route];
}

function decisionPanel({ row, saved, locked, message }) {
  const { signals, outcome } = row;
  const actionIcon = { ask: 'edit', execute: 'file', escalate: 'arrowUp', defer: 'time', refuse: 'log' }[outcome.route];
  const action = saved ? button('receipt', icon('file') + 'View decision #' + row.n, 'primary', 'data-id="' + row.n + '"')
    : button('commit', icon(actionIcon) + nextAction(row), 'primary');
  return `<section class="verdict">
    <div class="verdict-top">
      ${stamp(outcome.route)}
      ${button('explain', score(signals) + icon('info', 17), 'scores', 'aria-haspopup="dialog"')}
    </div>
    <p class="reason">${outcome.reason}</p>
    ${pair('Missing', signals.missing.join(' and ') || 'Nothing')}
    ${pair('Reversibility', signals.cost)}
    ${message ? '<p class="notice">' + message + '</p>' : ''}
    <div class="submit-row">${action}
      ${locked ? button('rehearse', 'New run', 'subtle') : button('explain', 'Why this call?', 'subtle', 'aria-haspopup="dialog"')}
    </div>
    <p class="local">${saved ? 'Saved in this browser. ' : 'Local rehearsal. '}Nothing is sent or printed.</p>
  </section>`;
}

export function deskView(context) {
  const { desk, database, row, settings, locked } = context;
  const nav = Object.entries(desks).map(([id, title]) =>
    button('desk',title,'',`data-id="${id}" aria-pressed="${desk === id}"`)).join('');
  const proof = `<div class="page-stack">
    ${edition(desk, row)}
    ${button('read', icon('zoom', 19),'enlarge','aria-label="Read the proof" aria-haspopup="dialog"')}
  </div>`;
  const panel = `<h1 id="jobTitle">${row.input.action}</h1>
    ${button('evidence', icon('source', 18) + evidenceTitle(row) + icon('next', 16), 'evidence-link',
      'aria-haspopup="dialog"')}
    ${options(desk, settings, locked)}
    ${decisionPanel(context)}`;
  return {
    nav, proof, panel,
    actions: button('audit', icon('log',19) + 'Audit trail' + (database.count ? ' (' + database.count + ')' : ''),
      'audit', 'aria-haspopup="dialog"') + button('guide',icon('guide',21),'guide','aria-label="Guide" aria-haspopup="dialog"')
  };
}

function heading(title, back) {
  const previous = back ? button(back, icon('back', 19), 'back', 'aria-label="Back"') : '';
  return `<div class="dialog-title">${previous}<h2 id="modalTitle">${title}</h2>
    ${button('close',icon('close'), 'close', 'aria-label="Close" autofocus')}</div>`;
}

function evidenceList(row) {
  const { signals, input } = row;
  return `<div class="evidence-list">${signals.evidence.map(item => {
    const path = item.path?.map(id => input.reports.find(r => id === r.id)?.name).filter(Boolean);
    const trail = path?.length > 1 ? `<small>${path.join(' → ')}</small>` : '';
    return `<div class="source-row ${item.accepted ? 'accepted' : 'excluded'}">
      ${icon(item.accepted ? 'check' : 'minus',18)}
      <div><b>${item.name}</b>${item.time ? '<span>' + item.time + '</span>' : ''}
        <p>${item.detail}</p>${trail}</div>
    </div>`;
  }).join('')}</div>`;
}

function evidenceModal({ row, settings, locked }) {
  const front = row.input.desk === 'front';
  const loop = settings.chain === 'loop';
  const detail = front ? `<p>Follow each report back to its first witness. Reprints inherit the age of the original.</p>` : '';
  const trial = front && !locked ?
    `<div class="challenge"><h3>Try a circular citation</h3>
      <p>What if the reporter’s notes also cite the Evening Star?</p>
      ${button('chain', loop ? 'Restore the first-hand notes' : 'Make the sources cite each other', 'outlined')}</div>` : '';
  return heading('Evidence') + `<section class="body">
    <h3>${evidenceTitle(row)}</h3>${detail}${evidenceList(row)}
    <p class="rule-note">Confidence ${row.signals.confidence}% · ${row.signals.basis}</p>${trial}
  </section>`;
}

function logic(row) {
  const { signals: s, outcome, trace } = row;
  const gap = s.conflict ? 'Conflicting evidence sets the gap to 3.' :
    'The gap is the unsupported fraction times 3, rounded up.';
  return `<section class="logic">
    <h3>${routes[outcome.route]} · ${outcome.rule}</h3>
    <p>${outcome.reason}</p>
    ${outcome.question ? '<p class="quote">' + outcome.question + '</p>' : ''}
    <h3>Confidence to act · ${s.confidence}%</h3>
    <p>${s.credits} of ${s.required} ${s.required === 1 ? 'requirement' : 'requirements'} met. ${s.basis} This measures evidence coverage.</p>
    <h3>Risk · ${s.risk}/10</h3>
    <div class="math">${pair('Reach', s.reach + ' of 4')}${pair('Difficulty of reversal',s.recovery + ' of 3')}${pair('Evidence gap',s.uncertainty + ' of 3')}</div>
    <p>${gap} Once blockers are resolved, a score of 7 or higher requires editor review.</p>
    <p>${s.harm} ${s.cost}</p>
    <details><summary>Scoring rules</summary>
      <p>Reach is 1 for a reader, 2 for a partner, 3 for a local edition and 4 for regional exposure or a pool of outlets.</p>
      <p>A queued replacement is reversible. Sharing an image adds 2 risk points. Printing adds 3.</p>
    </details>
    <details><summary>Rule order</summary>
      <p>The first matching rule sets the outcome. Later rules cannot override it.</p>
      ${trace.map(t => pair(t.name, t.applies ? routes[t.route] : 'Passed')).join('')}
    </details>
  </section>`;
}

function readModal({ desk, row }) {
  return heading('Edition proof') + `<section class="body proof-reader">
    ${edition(desk,row)}
    ${desk !== 'rights' ? '<h3>Night train returns</h3>' + story.map(p=>'<p>' + p + '</p>').join('') : ''}
    <p class="muted">A fictional story for a local rehearsal.</p>
  </section>`;
}

function auditModal({ database }) {
  const { history, count } = database;
  const rows = [...history].reverse().map(row => button('inspect',
    `<span class="number">#${row.n}</span><span><b>${row.input.action}</b>
      <small>Run ${row.run} · ${row.input.clock} · ${row.outcome.rule}</small></span>
      <strong>${routes[row.outcome.route]}</strong>${icon('next',17)}`,
    'audit-row', 'data-id="' + row.n + '"')).join('');
  return heading('Audit trail') + `<section class="body">
    ${count ? `<div class="audit-tools"><span>${icon('check',16)}${count} verified by replay</span>
      ${button('export',icon('download',17) + 'Export JSON','inline')}</div>${rows}` :
      '<p>No decisions recorded. Changing the facts updates the preview. Use the main action to record a decision.</p>'}
    <p class="muted">This trail lives only in this browser. Export a copy before clearing site data.</p>
    ${count ? button('rehearse',icon('reset',16)+'New rehearsal','inline') : ''}
  </section>`;
}

function inspection(context, row) {
  const available = context.database.outbox.some(doc => doc.n === row.n);
  return heading('Decision #' + row.n, 'audit') + `<section class="body">
    <p class="muted">${row.input.action} · ${row.input.clock}</p>
    ${logic(row)}
    <h3>Evidence used</h3>${evidenceList(row)}
    <p>Missing information · ${row.signals.missing.join(' and ') || 'None'}</p>
    <h3>Outcome</h3>
    <p>${row.outcome.artifact || (row.command.kind === 'withdraw' && row.outcome.route === 'execute' ? 'Ticket withdrawn' : 'No action taken')}</p>
    ${available ? button('receipt',icon('file',18)+'Open document','outlined','data-id="' + row.n + '"') :
      row.file ? '<p>The ticket was withdrawn.</p>' : ''}
    <details><summary>Complete record</summary><pre>${JSON.stringify(row, null, 2).replaceAll('&', '&amp;').replaceAll('<','&lt;')}</pre></details>
  </section>`;
}

function receipt(context, row, url) {
  const { outcome, n } = row;
  const withdraw = context.state.finished.delivery === n;
  const title = row.command.kind === 'withdraw' && outcome.route === 'execute' ? 'Ticket withdrawn' :
    { execute: outcome.artifact + ' ready', ask: 'Question drafted', defer: 'Hold recorded',
      escalate: 'Referral prepared', refuse: 'Action refused' }[outcome.route];
  return heading(title) + `<section class="body receipt">
    <p class="muted">Decision #${n} · Run ${row.run} · Local rehearsal</p>
    ${url ? '<img alt="' + outcome.artifact + '" src="' + url + '">' : '<p>' + outcome.reason + '</p>'}
    <div class="receipt-actions">
      ${url ? button('save-file', icon('download',18) + 'Save SVG', 'outlined', 'data-id="' + n + '"') : ''}
      ${button('inspect','Decision details' + icon('next',15),'inline','data-id="' + n + '"')}
    </div>
    ${withdraw ? button('withdraw',icon('reset',17) + 'Withdraw ticket', 'inline', 'data-id="' + n + '"') : ''}
  </section>`;
}

function guide() {
  return heading('How the desk works') + `<section class="body">
    <p>Try a shift at a fictional newspaper. The desk applies written rules to each proposed action. There is no live printer or messaging connection.</p>
    <h3>Change the facts</h3>
    <p>Try a station confirmation or move the desk clock. Each desk has its own sample clock. Time changes only when you choose it.</p>
    <h3>Inspect the call</h3>
    <p>Open the evidence below the headline. Three articles can share a single source. Select <b>Why this call?</b> to see the scores and policy.</p>
    <h3>Record the result</h3>
    <p>The main button saves the decision and prepares any local document. A refusal creates only an audit record. Waiting never triggers an automatic action.</p>
    <h3>Run it again</h3>
    <p>New rehearsal starts fresh cases on every desk. Earlier runs become read-only. Each run can issue one plate and one licensed copy. You can withdraw a replacement ticket within its run.</p>
  </section>`;
}

export function modalContent(action, context, row, url) {
  return {
    guide, read: readModal, evidence: evidenceModal, audit: auditModal,
    inspect: inspection, receipt,
    explain: () => heading('Why this call?') + '<div class="body">' + logic(context.row) + '</div>'
  }[action](context, row, url);
}

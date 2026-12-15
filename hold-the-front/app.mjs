import { defaults, desks, routes } from './policy.mjs';
import { canonical, project, review } from './audit.mjs';
import { openDesk, readDesk, commit } from './store.mjs';
import { button, deskView, modalContent } from './view.mjs';

const get = id => document.getElementById(id);
const modal = get('modal');
const main = document.querySelector('main');
let db;
let database;
let desk = 'front';
let settings;
let run;
let context;
let message = '';
let busy = false;
let previewURL;
let downloadURL;
let returnFocus;

function hydrate(snapshot, fresh = false) {
  database = snapshot;
  const last = snapshot.history.at(-1);
  run = last ? last.run + Number(fresh) : 1;
  settings = Object.fromEntries(Object.keys(desks).map(key => [key, defaults(key)]));
  for (const row of snapshot.history) {
    if (row.run === run && row.command.kind === 'review') {
      settings[row.input.desk] = { ...row.command.settings };
    }
  }
}

function render() {
  const state = project(database.history, run);
  const previous = state.latest[desk];
  const locked = Boolean(state.finished[desk]);
  const command = { kind: 'review', run, desk, settings: { ...settings[desk] } };
  const saved = locked || (previous && canonical(previous.command) === canonical(command));
  const row = saved ? previous : review(database.history, command);
  context = { database, state, row, saved, locked, message, desk, settings: settings[desk] };
  const view = deskView(context);
  for (const [id, html] of Object.entries(view)) get(id === 'nav' ? 'desks' : id).innerHTML = html;
  get('announcement').textContent = routes[row.outcome.route] + '. ' + row.outcome.reason +
    ' Confidence ' + row.signals.confidence + ' percent. Risk ' + row.signals.risk + ' out of ten.';
}

function releasePreview() {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = null;
}

function show(name, id) {
  releasePreview();
  // A saved decision or source edit replaces the original trigger in the DOM.
  if (!modal.open) returnFocus = { receipt: '.submit-row .primary', evidence: '.evidence-link' }[name];
  const row = database.history.find(item => item.n === Number(id));
  if (name === 'receipt') {
    const file = database.outbox.find(document => document.n === row.n);
    if (file) previewURL = URL.createObjectURL(new Blob([file.body], { type: 'image/svg+xml' }));
  }
  modal.className = name;
  modal.innerHTML = modalContent(name, context, row, previewURL);
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal.querySelector('.close')?.focus({ preventScroll: true });
}

function download(filename, type, content) {
  if (downloadURL) URL.revokeObjectURL(downloadURL);
  downloadURL = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = downloadURL;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

function fail(error) {
  modal.close();
  get('loading').hidden = false;
  main.hidden = true;
  get('desks').replaceChildren();
  get('actions').replaceChildren();
  const text = error.message === 'Use HTTPS or localhost to verify the audit.' ? error.message :
    'The local audit could not be opened or verified. Check browser storage. The desk will leave the records untouched.';
  get('loading').innerHTML = '<h1>Desk unavailable</h1><p>' + text + '</p>' + button('reload','Try again','primary');
}

async function record(command) {
  busy = true;
  document.body.setAttribute('aria-busy', 'true');
  try {
    const result = await commit(db, database, command);
    database = result.snapshot;
    message = '';
    render();
    show('receipt', result.record.n);
  } catch (error) {
    if (modal.open) modal.close();
    hydrate(await readDesk(db));
    message = error.message === 'stale' ?
      'The audit changed in another tab. Review the latest decision before continuing.' :
      'Could not confirm the write. Check the audit and available browser storage.';
    render();
  } finally {
    busy = false;
    document.body.removeAttribute('aria-busy');
  }
}

async function act({ action, key, value, id }) {
  switch (action) {
    case 'reload': return location.reload();
    case 'close': return modal.close();
    case 'desk':
      message = '';
      desk = id;
      render();
      get('desks').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
      window.scrollTo(0, 0);
      return;
    case 'choose':
      if (context.locked) return;
      settings[desk][key] = value;
      message = '';
      render();
      get('panel').querySelector('[data-key="' + key + '"][aria-pressed=true]').focus({ preventScroll: true });
      return;
    case 'chain':
      if (context.locked) return;
      settings.front.chain = settings.front.chain === 'wire' ? 'loop' : 'wire';
      render();
      return show('evidence');
    case 'commit':
      if (!context.saved) await record(context.row.command);
      return;
    case 'withdraw':
      return record({ kind: 'withdraw', run, ticket: Number(id), clock: settings.delivery.clock });
    case 'rehearse':
      if (modal.open) modal.close();
      hydrate(database, true);
      message = 'Fresh run. Earlier records remain in the audit.';
      render();
      window.scrollTo(0, 0);
      return;
    case 'export': {
      const file = { count: database.count, head: database.head, decisions: database.history };
      return download('bellwether-audit.json', 'application/json', JSON.stringify(file, null, 2));
    }
    case 'save-file': {
      const row = database.history.find(item => item.n === Number(id));
      const data = database.outbox.find(item => item.n === row.n);
      return download(row.file.name, 'image/svg+xml', data.body);
    }
    default: show(action, id);
  }
}

document.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || busy || target.disabled) return;
  act(target.dataset).catch(fail);
});
modal.addEventListener('close', () => {
  if (modal.open) return;
  releasePreview();
  modal.replaceChildren();
  if (returnFocus && document.activeElement === document.body) {
    document.querySelector(returnFocus)?.focus({ preventScroll: true });
  }
  returnFocus = null;
});

async function start() {
  db = await openDesk();
  hydrate(await readDesk(db));
  desk = database.history.at(-1)?.input.desk || 'front';
  render();
  main.hidden = false;
  get('loading').hidden = true;
}
start().catch(fail);

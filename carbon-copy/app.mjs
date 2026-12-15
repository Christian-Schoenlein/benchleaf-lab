import { allCandidates, fileById, protect, Stop } from './model.mjs';
import { deleteProofs, openArchive, readArchive, restoreProofs, withdrawOrder } from './archive.mjs';
import { details, displayPlan, present } from './view.mjs';

const get = id => document.getElementById(id);
const main = document.querySelector('main');
const review = get('review');
const panel = get('panel');
const detail = get('detail');
const mobile = matchMedia('(max-width: 930px)');
let db;
let busy = false;
let context;

function load(snapshot, screen = snapshot.receipt ? 'saved' : 'review', extra = {}) {
  context = {
    snapshot, screen, test: false, after: screen === 'saved',
    intent: snapshot.receipt?.request ?? allCandidates(snapshot),
    ...extra
  };
}

function draw(restoreFocus = false) {
  const prior = document.activeElement;
  const keep = restoreFocus && prior?.dataset.action;
  context.plan = displayPlan(context);
  const html = present(context);
  get('tools').innerHTML = html.tools;
  get('board').innerHTML = html.board;
  review.innerHTML = html.review;
  get('mobileBar').innerHTML = html.mobile;
  get('announcement').textContent = html.status;
  if (keep) {
    const index = prior.dataset.id ? '[data-id="' + prior.dataset.id + '"]' : '';
    document.querySelector('[data-action="' + keep + '"]' + index)?.focus({ preventScroll: true });
  }
}

function openPanel() {
  if (!mobile.matches || panel.open) return;
  panel.append(review);
  panel.showModal();
  panel.scrollTop = 0;
}

panel.addEventListener('close', () => {
  if (!panel.open) get('desk').append(review);
});
mobile.addEventListener('change', () => {
  if (!mobile.matches && panel.open) panel.close();
});

function fail(error) {
  const message = {
    origin: 'Open this sample over HTTPS or localhost so your browser can verify photo data.',
    samples: 'A sample image could not load. Check the connection to this site and try again.',
    integrity: 'The archive could not be verified. Changes are disabled to protect the existing data.'
  }[error.code] || 'The archive could not open. Check that site storage is enabled and there is room for the sample images.';
  if (detail.open) detail.close();
  if (panel.open) panel.close();
  main.hidden = true;
  get('tools').replaceChildren();
  get('loading').innerHTML = `<h1>Archive unavailable</h1><p>${message}</p><button class="primary" data-action="reload">Try again</button>`;
  get('loading').hidden = false;
}

async function apply(action) {
  const { snapshot, plan, test } = context;
  busy = true;
  main.setAttribute('aria-busy', 'true');
  review.setAttribute('aria-busy', 'true');
  try {
    if (action === 'approve') {
      if (context.screen !== 'review' || !plan.ready) return;
      load(await deleteProofs(db, snapshot, plan.request, test));
    } else if (action === 'undo') {
      load(await restoreProofs(db, snapshot), 'restored', { prior: snapshot });
    } else if (action === 'withdraw') {
      load(await withdrawOrder(db, snapshot));
    }
  } catch (error) {
    const fresh = await readArchive(db);
    const rush = fileById(fresh.links, 'rush');
    if (error instanceof Stop && error.code === 'missing-link' && rush && !fresh.receipt) {
      load(fresh, 'caught', { intent: rush.request });
    } else {
      const notice = error.code === 'changed' ?
        'The archive changed in another tab. Check the latest files before continuing.' :
        'The change could not be verified. Review the current archive before trying again.';
      load(fresh, undefined, { notice });
    }
  } finally {
    busy = false;
    main.removeAttribute('aria-busy');
    review.removeAttribute('aria-busy');
  }
  draw();
  panel.scrollTop = 0;
  if (mobile.matches) openPanel();
  else if (get('reviewTitle').getBoundingClientRect().top < 0) window.scrollTo(0, 0);
  get('reviewTitle').focus({ preventScroll: true });
}

function updateIntent(intent) {
  context.intent = intent;
  context.screen = 'review';
  context.after = false;
  context.test = false;
  context.notice = '';
}

async function handle(action, id) {
  if (action === 'reload') return location.reload();
  if (action === 'back') return panel.close();
  if (action === 'panel') return openPanel();
  if (action === 'close') return detail.close();
  if (['compare', 'archive', 'guide', 'storage', 'job'].includes(action)) {
    detail.classList.toggle('comparing', action === 'compare');
    detail.innerHTML = details(action, context, id);
    detail.showModal();
    detail.scrollTop = 0;
    return;
  }
  if (detail.open) detail.close();
  if (['approve', 'undo', 'withdraw'].includes(action)) return apply(action);
  const { plan, snapshot, screen } = context;
  switch (action) {
    case 'before': context.after = false; break;
    case 'after': context.after = true; break;
    case 'use-twin': updateIntent({ ...plan.request, relink: true }); break;
    case 'keep-job': {
      const { target } = fileById(snapshot.links, id);
      updateIntent({ ...plan.request, ids: plan.request.ids.filter(item => item !== target) });
      break;
    }
    case 'protect': updateIntent(protect(plan)); break;
    case 'clear': updateIntent({ ids: [], relink: false }); break;
    case 'all': updateIntent(allCandidates(snapshot)); break;
    case 'restart':
      load(snapshot);
      if (panel.open) panel.close();
      break;
    case 'cancel': load(snapshot, 'cancelled'); break;
    case 'test': context.test = !context.test; break;
    case 'toggle': {
      if (screen !== 'review') return;
      const { ids, relink } = plan.request;
      updateIntent({ ids: ids.includes(id) ? ids.filter(f => f !== id) : [...ids, id], relink });
      break;
    }
    default: return;
  }
  draw(true);
  if (['protect', 'cancel', 'restart'].includes(action)) {
    panel.scrollTop = 0;
    // Keep approval a distinct gesture. Enter on a repair never commits.
    get('reviewTitle').focus({ preventScroll: true });
  }
}

let previousGesture;
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || busy) return;
  // Reject the second half of a double click if a different control has
  // appeared under the pointer. Approval always needs a separate gesture.
  const previous = previousGesture;
  previousGesture = { timeStamp: event.timeStamp, detail: event.detail, clientX: event.clientX, clientY: event.clientY };
  if (['approve', 'undo', 'withdraw'].includes(button.dataset.action) && event.detail &&
      previous?.detail && event.timeStamp - previous.timeStamp < 460 &&
      (event.detail > 1 || Math.hypot(previous.clientX - event.clientX, previous.clientY - event.clientY) < 2)) return;
  handle(button.dataset.action, button.dataset.id).catch(fail);
});

detail.addEventListener('input', event => {
  if (event.target.type === 'range') {
    event.target.closest('.wipe').style.setProperty('--split', event.target.value + '%');
  }
});

async function start() {
  db = await openArchive();
  load(await readArchive(db));
  draw();
  get('loading').hidden = true;
  main.hidden = false;
}
start().catch(fail);

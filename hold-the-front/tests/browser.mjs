// Optional, isolated end-to-end checks. No external sites or user profiles.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';
import { hash, verify } from '../audit.mjs';

const prefix = '/test/nested/hold-the-front/';
const types = {
  html: 'text/html; charset=utf-8', mjs: 'text/javascript', css: 'text/css',
  svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2'
};
const server = createServer(async (req, res) => {
  const relative = req.url.slice(prefix.length) || 'index.html';
  const type = types[relative.split('.').at(-1)];
  if (!req.url.startsWith(prefix) || !type || !/^(?:(?:art|type)\/)?[\w-]+\.\w+$/.test(relative)) {
    return res.writeHead(404).end();
  }
  try {
    const data = await readFile(new URL('../' + relative, import.meta.url));
    res.writeHead(200, { 'Content-Type': type }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const url = origin + prefix;

const selector = (action, id) => '[data-action="' + action + '"]' +
  (id ? '[data-' + (action === 'choose' ? 'value' : 'id') + '="' + id + '"]' : '');
const click = (p, action, id) => p.locator(selector(action, id) + ':visible').first().click();
const title = p => p.locator('#panel h1').waitFor();
const text = (p, sel) => p.locator(sel).innerText();
const close = async p => {
  await click(p, 'close');
  await p.locator('dialog').waitFor({ state: 'hidden' });
};
async function choose(p, value, route) {
  await click(p, 'choose', value);
  assert.equal((await text(p, '.stamp')).trim(), route);
}
async function commit(p, heading) {
  await click(p, 'commit');
  await p.getByRole('heading', { name: heading, exact: true }).waitFor();
}
async function download(p, action, name) {
  const [file] = await Promise.all([p.waitForEvent('download'), click(p, action)]);
  assert.equal(file.suggestedFilename(), name);
  return readFile(await file.path(), 'utf8');
}
async function localData(p) {
  return p.evaluate(async () => {
    const { readDesk, openDesk } = await import('./store.mjs');
    const db = await openDesk();
    try {
      return await readDesk(db);
    } finally {
      db.close();
    }
  });
}

async function workflow(p) {
  await p.goto(url);
  await title(p);
  assert.equal((await text(p, '.stamp')).trim(), 'Ask');
  await click(p, 'read');
  assert.match(await text(p, '.body'), /lantern makers/);
  await close(p);
  await click(p, 'evidence');
  assert.match(await text(p, '.evidence-list'), /Repeats festival briefing/);
  await click(p, 'chain');
  assert.equal(await p.getByText('Circular citation', { exact: true }).count(), 3);
  assert.match(await text(p, '.rule-note'), /Confidence 0%/);
  await close(p);
  assert.equal((await localData(p)).history.length, 0);
  await commit(p, 'Question drafted');
  await close(p);
  await p.reload();
  await title(p);
  assert.match(await text(p, '.evidence-link'), /0 independent sources/);
  await click(p, 'evidence');
  await click(p, 'chain');
  await close(p);
  await choose(p, 'denies', 'Refuse');
  await choose(p, 'confirms', 'Execute');
  await choose(p, '18:35', 'Escalate');
  await choose(p, '18:00', 'Execute');
  await choose(p, 'region', 'Escalate');
  await click(p, 'explain');
  await p.getByText('Rule order', { exact: true }).click();
  assert.match(await text(p, '.logic'), /Risk of 7 or higher/);
  await close(p);
  await commit(p, 'Referral prepared');
  await close(p);
  await choose(p, 'town', 'Execute');
  await commit(p, 'Press plate ready');
  const plate = await download(p, 'save-file', 'bellwether-3.svg');
  assert.match(plate, /data:image\/png;base64,/);
  await close(p);
  assert.equal(await p.locator('.choices button:enabled').count(), 0);

  await click(p, 'desk', 'rights');
  await commit(p, 'Hold recorded');
  await close(p);
  await choose(p, '18:20', 'Execute');
  await choose(p, '18:35', 'Refuse');
  await commit(p, 'Action refused');
  assert.equal(await p.locator('.receipt img').count(), 0);
  await close(p);
  await choose(p, '18:20', 'Execute');
  await commit(p, 'Licensed print ready');
  await close(p);

  await click(p, 'desk', 'delivery');
  await choose(p, 'delivered', 'Escalate');
  await choose(p, 'out', 'Defer');
  await choose(p, 'missed', 'Execute');
  await commit(p, 'Replacement ticket ready');
  await close(p);
  await p.reload();
  await title(p);
  const queued = await localData(p);
  assert.deepEqual(queued.outbox.map(file => file.n), [1, 2, 3, 4, 6, 7]);
  await click(p, 'receipt', '7');
  await click(p, 'withdraw', '7');
  await p.getByRole('heading', { name: 'Ticket withdrawn' }).waitFor();
  assert.match(await text(p, '.receipt.body'), /removed from the local queue/);
  await close(p);
  await p.reload();
  await title(p);
  assert.ok(await p.locator('.choices button:enabled').count());
  await click(p, 'audit');
  await click(p, 'inspect', '7');
  assert.match(await text(p, 'dialog'), /The ticket was withdrawn/);
  await p.getByText('Complete record', { exact: true }).click();
  assert.match(await text(p, 'pre'), /Replacement ticket/);
  await p.locator('dialog [data-action="audit"]').click();
  const log = JSON.parse(await download(p, 'export', 'bellwether-audit.json'));
  assert.equal(log.count, 8);
  assert.equal(log.decisions[2].file.digest, await hash(plate));
  assert.deepEqual(log.decisions.map(row => row.outcome.route),
    ['ask', 'escalate', 'execute', 'defer', 'refuse', 'execute', 'execute', 'execute']);
  const { outbox } = await localData(p);
  assert.deepEqual(outbox.map(file => file.n), [1, 2, 3, 4, 6]);
  assert.deepEqual(await verify(log.decisions, outbox), { count: log.count, head: log.head });
  await p.locator('dialog [data-action="rehearse"]').click();
  await click(p, 'desk', 'front');
  assert.equal((await text(p, '.stamp')).trim(), 'Ask');
  await commit(p, 'Question drafted');
  const newRun = (await localData(p)).history.at(-1);
  assert.equal(newRun.run, 2);
  assert.equal(newRun.previous, log.head);
}

async function keyboard(p) {
  await p.goto(url);
  await title(p);
  await p.locator('.evidence-link').focus();
  await p.keyboard.press('Enter');
  await p.locator('[data-action="chain"]').focus();
  await p.keyboard.press('Enter');
  assert.match(await text(p, '#announcement'), /Confidence 0 percent/);
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement.matches('.evidence-link'));
  await p.locator('.submit-row .primary').focus();
  await p.keyboard.press('Enter');
  await p.locator('dialog[open] .receipt').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForFunction(() => document.activeElement.matches('.submit-row .primary'));
  assert.equal((await localData(p)).history.length, 1);
}

async function concurrentEdits(p) {
  const second = await p.context().newPage();
  await Promise.all([p, second].map(async page => {
    await page.goto(url);
    await title(page);
    await click(page, 'desk', 'delivery');
  }));
  await Promise.all([p, second].map(page => click(page, 'commit')));
  const messages = await Promise.all([p, second].map(async page => {
    await page.locator('.notice, dialog[open]').waitFor();
    return text(page, '.notice, dialog[open]');
  }));
  assert.ok(messages.some(text => text.includes('audit changed in another tab')));
  assert.ok(messages.some(text => text.includes('Replacement ticket ready')));
  const desk = await localData(p);
  assert.equal(desk.history.length, 1);
  assert.equal(desk.outbox.length, 1);
  await second.close();
  // Damage a document only inside this disposable test profile.
  await p.evaluate(async () => {
    const { openDesk } = await import('./store.mjs');
    const db = await openDesk();
    const tx = db.transaction(['outbox'], 'readwrite');
    tx.objectStore('outbox').put({ n: 1, body: 'unreadable test document' });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = reject;
    });
    db.close();
  });
  await p.reload();
  await p.getByText('Desk unavailable').waitFor();
  assert.equal(await p.locator('[data-action="commit"]:visible').count(), 0);
}

async function check(browser, operation, width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const errors = [];
  context.setDefaultTimeout(7500);
  context.on('page', p => {
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  });
  await context.route('**/*', route => {
    const target = route.request().url();
    if (target.startsWith(origin + '/') || /^(blob:|data:)/.test(target)) return route.continue();
    errors.push('Unexpected request outside the local test server');
    return route.abort();
  });
  try {
    const page = await context.newPage();
    await operation(page);
    assert.deepEqual(errors, []);
    console.log('Passed', browser.browserType().name(), width + '×' + height, operation.name);
  } finally {
    await context.close();
  }
}

try {
  for (const engine of [chromium, webkit, firefox]) {
    const browser = await engine.launch({ headless: true });
    try {
      await check(browser, workflow, 1440, 900);
      await check(browser, workflow, 390, 844);
      await check(browser, keyboard, 1280, 720);
      await check(browser, concurrentEdits, 1280, 720);
    } finally {
      await browser.close();
    }
  }
} finally {
  server.close();
}

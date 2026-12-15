// Optional integration test. Start with a disposable browser profile on loopback.
import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { chromium, firefox, webkit } from 'playwright';

const engines = { chromium, firefox, webkit };
const types = { mjs: 'application/javascript', html: 'text/html', svg: 'image/svg+xml',
  css: 'text/css', jpg: 'image/jpeg', woff2: 'font/woff2' };
const base = '/test/entries/carbon-copy/';
const server = createServer(async (req, res) => {
  const relative = req.url.slice(base.length) || 'index.html';
  const type = types[relative.split('.').at(-1)];
  if (!req.url.startsWith(base) || !/^(?:proofs\/|type\/)?[\w-]+\.\w+$/.test(relative) || !type) {
    return res.writeHead(404).end();
  }
  try {
    const file = await readFile(new URL('../' + relative, import.meta.url));
    res.writeHead(200, { 'Content-Type': type }).end(file);
  } catch {
    res.writeHead(404).end();
  }
});

const control = (page, action, id) => page.locator(
  '[data-action="' + action + '"]' + (id ? '[data-id="' + id + '"]' : '') + ':visible').first();
const click = (page, action, id) => control(page, action, id).click();
const title = (page, text) => page.locator('#reviewTitle').filter({ hasText: text }).waitFor();

// Hash a raw database read independently of the app's receipt and image cache.
async function records(page) {
  return page.evaluate(async () => {
    const done = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await done(indexedDB.open('carbon-copy-north-coast-v1'));
    const tx = db.transaction(['files', 'vault', 'links', 'meta']);
    const [files, vault, links, header] = await Promise.all([
      ...['files', 'vault', 'links'].map(name => done(tx.objectStore(name).getAll())),
      done(tx.objectStore('meta').get('archive'))
    ]);
    db.close();
    const fingerprint = async ({ blob, ...fields }) => {
      const bytes = blob instanceof Blob ? await blob.arrayBuffer() : blob;
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      return { ...fields, actualSize: bytes.byteLength, actualHash: Array.from(new Uint8Array(hash)) };
    };
    return {
      files: await Promise.all(files.map(fingerprint)),
      vault: await Promise.all(vault.map(fingerprint)), links, header
    };
  });
}

async function run(browser, url, mobile) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 720 };
  const ctx = await browser.newContext({ viewport, hasTouch: mobile });
  const errors = [];
  const page = await ctx.newPage();
  ctx.setDefaultTimeout(7500);
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => {
    if (!req.url().startsWith(url) && !req.url().startsWith('blob:')) errors.push(req.url());
  });
  // Observe successful IDB delete requests *before* transaction completion.
  await page.addInitScript(() => {
    const remove = IDBObjectStore.prototype.delete;
    window.traces = { staged: [], aborted: 0 };
    IDBObjectStore.prototype.delete = function (id) {
      const request = remove.apply(this, arguments);
      if (this.name === 'files') {
        request.addEventListener('success', () => window.traces.staged.push(id));
        this.transaction.addEventListener('abort', () => window.traces.aborted++, { once: true });
      }
      return request;
    };
  });
  await page.goto(url);
  await control(page, 'before').waitFor();
  const original = await records(page);
  assert.equal(original.files.length, 12);
  assert.equal(original.files.reduce((sum, f) => sum + f.actualSize, 0), 7170058);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  await click(page, 'compare', 'Swell-v1');
  await page.locator('input[type=range]').press('ArrowRight');
  assert.match(await page.locator('.wipe-proof').evaluate(n => getComputedStyle(n).clipPath), /49%/);
  await click(page, 'close');
  await click(page, 'toggle', 'Swell-v1');
  await click(page, 'after');
  await click(page, 'before');
  if (mobile) await click(page, 'panel');
  assert.equal(await control(page, 'approve').count(), 0);
  await click(page, 'job', 'cover');
  await click(page, 'use-twin');
  await click(page, 'job', 'lab');
  await click(page, 'keep-job');
  assert.match(await control(page, 'approve').innerText(), /4/);
  await click(page, 'cancel');
  await title(page, 'Cleanup canceled');
  assert.deepEqual(await records(page), original);
  await click(page, 'restart');

  if (mobile) await click(page, 'panel');
  await click(page, 'protect');
  await click(page, 'test');
  assert.deepEqual(await records(page), original);
  await click(page, 'approve');
  await title(page, 'Deletion stopped');
  const stopped = await records(page);
  const trace = await page.evaluate(() => window.traces);
  assert.equal(trace.staged.length, 5);
  assert.equal(trace.aborted, 5);
  assert.deepEqual(stopped.files, original.files);
  assert.deepEqual(stopped.vault, []);
  assert.deepEqual(stopped.header, original.header);
  assert.deepEqual(stopped.links.slice(0, 2), original.links);
  assert.equal(stopped.links.at(-1).target, 'Lido-copy');

  await click(page, 'protect');
  await control(page, 'approve').focus();
  await page.keyboard.press('Enter');
  await title(page, 'Deleted 4 proofs');
  const saved = await records(page);
  assert.equal(saved.files.length, 8);
  assert.equal(saved.vault.length, 1);
  assert.equal(saved.vault[0].actualSize, 705397);
  assert.equal(saved.links[0].target, 'Cove');
  assert.equal(saved.links.at(-1).target, 'Lido-copy');
  assert.ok(saved.links.every(link => saved.files.some(f => f.id === link.target)));

  await page.reload();
  if (mobile) await click(page, 'panel');
  await click(page, 'undo');
  await title(page, 'Restored 4 proofs');
  const restored = await records(page);
  assert.deepEqual(restored.files, original.files);
  assert.deepEqual(restored.links, stopped.links);
  assert.deepEqual(restored.vault, []);
  assert.equal(restored.header.receipt, null);
  await page.locator('#review [data-action="archive"]').click();
  await click(page, 'withdraw');
  await control(page, 'protect').waitFor();
  assert.deepEqual((await records(page)).links, original.links);

  if (!mobile) {
    const second = await ctx.newPage();
    await second.goto(url);
    await Promise.all([page, second].map(tab => click(tab, 'protect')));
    await Promise.all([page, second].map(async tab => {
      await control(tab, 'approve').focus();
      await tab.keyboard.press('Enter');
    }));
    await Promise.all([page, second].map(tab => title(tab, 'Deleted 5 proofs')));
    const notices = await Promise.all([page, second].map(tab => tab.locator('.notice').count()));
    assert.equal(notices[0] + notices[1], 1);
    const latest = await records(page);
    assert.equal(latest.header.revision, restored.header.revision + 2);
    assert.equal(latest.files.length, 7);
    await click(second, 'undo');
    await title(second, 'Restored 5 proofs');
    assert.deepEqual((await records(page)).files, original.files);
  }

  assert.deepEqual(errors, []);
  await ctx.close();
}

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const url = 'http://127.0.0.1:' + server.address().port + base;
  const requested = process.argv.slice(2);
  for (const id of requested.length ? requested : Object.keys(engines)) {
    const browser = await engines[id].launch({ headless: true });
    try {
      for (const phone of [false, true]) {
        await run(browser, url, phone);
        console.log('Passed', id, browser.version(), phone ? 'phone' : 'desktop');
      }
    } finally { await browser.close(); }
  }
} finally { server.close(); }

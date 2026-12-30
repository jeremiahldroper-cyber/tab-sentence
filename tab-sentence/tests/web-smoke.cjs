// Browser integration tests against the actual exported Expo application.
// Run npm run test:web after npm run build:web. No production data is used.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(process.env.WEB_EXPORT_DIR || 'dist');
let server, browser, url;
const stored = { id: 'legacy-tab-1', name: 'Existing tab', notes: 'Keep these notes', input: 'E1h2p1A3', tuningKey: 'Standard Guitar', wrapAt: 0 };
const initialTab = 'e|----------\nB|----------\nG|2h4p2/5---\nD|----------\nA|----------\nE|----------';
const crossTab = 'e|----------\nB|----------\nG|-----/5---\nD|---p7-----\nA|-h4-------\nE|3---------';

before(async () => {
  assert.ok(fs.existsSync(path.join(root, 'index.html')), 'Export the web app first (npm run build:web).');
  server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
    const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
    res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_BIN || undefined, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { if (browser) await browser.close(); if (server) await new Promise(resolve => server.close(resolve)); });

async function open(viewport, seed = false) {
  const context = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'], colorScheme: 'light' });
  if (seed) await context.addInitScript(({ stored }) => {
    if (localStorage.getItem('stage3-test-seeded')) return;
    localStorage.setItem('stage3-test-seeded', '1');
    localStorage.setItem('@tabsentence_saved', JSON.stringify([stored]));
    localStorage.setItem('@tabsentence_input', 'G2h4p2/5');
    localStorage.setItem('@tabsentence_wrap', '0');
    localStorage.setItem('@tabsentence_tuning_key', 'Standard Guitar');
  }, { stored });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  await page.getByTestId('tab-input').waitFor();
  return { context, page, errors };
}
const click = (p, value) => p.getByText(value, { exact: true }).click();
const input = p => p.getByTestId('tab-input');
const preview = p => p.getByTestId('tab-preview-text');
async function expectPreview(p, text) {
  await p.waitForFunction(text => document.querySelector('[data-testid="tab-preview-text"]')?.textContent === text, text);
  assert.equal(await preview(p).textContent(), text);
}
async function setInput(p, value) { await input(p).fill(value); }
async function expectStored(p, fn, arg) { await p.waitForFunction(fn, arg); }
async function tuning(p, from, to) { await click(p, from); await p.getByText('Select Tuning', { exact: true }).waitFor(); await click(p, to); await p.getByText('Select Tuning', { exact: true }).waitFor({ state: 'hidden' }); }

// Separate contexts isolate saved data and simulate first-launch preferences.
test('phone-sized web: restores previous data, live conversion and actual clipboard', async () => {
  const { context, page: p, errors } = await open({ width: 390, height: 844 }, true);
  try {
    assert.equal(await input(p).inputValue(), 'G2h4p2/5');
    await expectPreview(p, initialTab);
    await click(p, 'COPY');
    await p.getByText('✓ Copied!', { exact: true }).waitFor();
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), initialTab);
    await p.getByText('COPY', { exact: true }).waitFor();
    await setInput(p, 'E3hA4pD7/ G5');
    await expectPreview(p, crossTab);
    await setInput(p, '(G2B3e2)G5');
    await expectPreview(p, 'e|2-----\nB|3-----\nG|2-5---\nD|------\nA|------\nE|------');
    await setInput(p, 'E12A3');
    await expectPreview(p, 'e|-------\nB|-------\nG|-------\nD|-------\nA|---3---\nE|12-----');
    await setInput(p, 'E1h2p1\nG2h4p2/5');
    await expectPreview(p, 'e|--------\nB|--------\nG|--------\nD|--------\nA|--------\nE|1h2p1---\n\n' + initialTab);
    await p.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error('permission denied'); }; document.execCommand = () => false; });
    await click(p, 'COPY');
    await p.getByText('Copy failed', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('phone-sized web: all tuning presets, button input, glossary, wrap controls and scrolling', async () => {
  const { context, page: p, errors } = await open({ width: 390, height: 844 }, true);
  try {
    await click(p, '✕ Clear'); await click(p, 'E'); await click(p, '1'); await click(p, 'h'); await click(p, 'A'); await click(p, '4');
    assert.equal(await input(p).inputValue(), 'E1hA4');
    await expectPreview(p, 'e|------\nB|------\nG|------\nD|------\nA|-h4---\nE|1-----');
    await click(p, '✕ Clear'); await click(p, '('); await click(p, 'G'); await click(p, '2'); await click(p, 'B'); await click(p, '3'); await click(p, 'e'); await click(p, '2'); await click(p, ')');
    assert.equal(await input(p).inputValue(), '(G2B3e2)');
    await expectPreview(p, 'e|2---\nB|3---\nG|2---\nD|----\nA|----\nE|----');
    await click(p, 'E');
    await tuning(p, 'Standard Guitar', 'Drop D');
    await click(p, '2'); // the previously pending E selection must be cleared
    assert.equal(await input(p).inputValue(), '(G2B3e2)');
    await setInput(p, 'd3D2');
    await expectPreview(p, 'e|------\nB|------\nG|------\nd|3-----\nA|------\nD|--2---');
    const presets = [
      ['Open G', '4d1G2', ['4d','B','g','3d','G','2d']],
      ['DADGAD', '4d1a2', ['4d','a','G','3d','A','2d']],
      ['Bass', 'G2E1', ['G','D','A','E']],
      ['5-String Bass', 'B0G2', ['G','D','A','E','B']],
      ['Ukulele', 'A2g1', ['A','E','C','g']],
      ['Baritone Ukulele', 'e2D1', ['e','B','G','D']],
      ['Standard Guitar', 'E1A2', ['e','B','G','D','A','E']]
    ];
    let from = 'Drop D';
    for (const [to, sentence, labels] of presets) {
      await tuning(p, from, to); await setInput(p, sentence);
      await p.waitForFunction(labels => document.querySelector('[data-testid="tab-preview-text"]')?.textContent.split('\n').map(l => l.split('|')[0].trim()).join(',') === labels.join(','), labels);
      from = to;
    }
    await setInput(p, 'E1A2D3G4B5e6'.repeat(12));
    const lines = (await preview(p).textContent()).split('\n');
    assert.equal(lines.length, 6);
    assert.equal(new Set(lines.map(l => l.length)).size, 1);
    const scroll = p.getByTestId('tab-preview-scroll');
    await p.waitForFunction(() => { const e = document.querySelector('[data-testid="tab-preview-scroll"]'); return e.scrollWidth > e.clientWidth; });
    assert.ok(await scroll.evaluate(e=>{ e.scrollLeft=50;return e.scrollLeft>0; }));
    await click(p, 'No Limit'); await click(p, '40 chars');
    await p.waitForFunction(() => document.querySelector('[data-testid="tab-preview-text"]')?.textContent.includes('\n\n'));
    for (const line of (await preview(p).textContent()).split('\n').filter(Boolean)) assert.ok(line.split('|')[1].length <= 40);
    await click(p, 'Glossary'); await p.getByText('Notation Guide', { exact: true }).waitFor();
    await click(p, 'Tab Studio'); assert.equal(await input(p).inputValue(), 'E1A2D3G4B5e6'.repeat(12));
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test('desktop web: save, reload, load, update, cancel deletion, delete and persist', async () => {
  const { context, page: p, errors } = await open({ width: 1280, height: 800 }, true);
  try {
    await click(p, 'My Library'); await p.getByText('Existing tab', { exact: true }).waitFor();
    await click(p, '↑ Load into Studio'); assert.equal(await input(p).inputValue(), stored.input);
    await setInput(p, 'E3h4'); await click(p, 'SAVE'); await p.getByText('Update "Existing tab"?', { exact: true }).waitFor(); await click(p, 'Update');
    await expectStored(p, () => JSON.parse(localStorage.getItem('@tabsentence_saved'))[0].input === 'E3h4');
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('@tabsentence_saved'))[0].notes), stored.notes);
    await click(p, 'SAVE'); await click(p, 'Save as New Tab Instead');
    await p.getByPlaceholder('Tab title / song name').fill('New tab'); await p.getByPlaceholder('Notes (optional, e.g. played with overdrive)').fill('New notes'); await click(p, 'Save Tab');
    await expectStored(p, () => JSON.parse(localStorage.getItem('@tabsentence_saved')).length === 2);
    await p.reload(); await input(p).waitFor(); assert.equal(await input(p).inputValue(), 'E3h4');
    await click(p, 'My Library'); await p.getByText('New tab', { exact: true }).waitFor(); await p.getByText('Existing tab', { exact: true }).waitFor();
    p.once('dialog', d => d.dismiss()); await p.getByRole('button', { name: 'Delete New tab' }).click(); assert.equal(await p.getByText('New tab', { exact: true }).count(), 1);
    p.once('dialog', d => d.accept()); await p.getByRole('button', { name: 'Delete New tab' }).click(); await p.getByText('New tab', { exact: true }).waitFor({ state: 'hidden' });
    await expectStored(p, () => JSON.parse(localStorage.getItem('@tabsentence_saved')).length === 1);
    await p.reload(); await input(p).waitFor(); await click(p, 'My Library'); await p.getByText('Existing tab', { exact: true }).waitFor(); assert.equal(await p.getByText('New tab', { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

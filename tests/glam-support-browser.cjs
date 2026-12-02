const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
const http = require('node:http');
const root = resolve(__dirname, '../glam/staff/support');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAF0lEQVR4nGP8z0AaYCJR/aiGUQ1DSAMAQC4BH2bjRnMAAAAASUVORK5CYII=','base64');
let record;
let ownerMode = false;
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const reply = (body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (url.pathname === '/staff/api/support' || url.pathname === '/staff/api/support-owner') {
    if (url.searchParams.has('role')) return reply({ owner: ownerMode });
    const dashboard = url.pathname.endsWith('-owner');
    if (dashboard && !ownerMode) return reply({ error: 'Kjo faqe është vetëm për pronarin.' }, 403);
    if (req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const data = JSON.parse(Buffer.concat(chunks));
      if (dashboard) {
        assert.equal(data.action, 'settings');
        return reply({ ok: true });
      }
      assert.equal(data.screenshot.mime, 'image/jpeg');
      assert.equal(data.subject, '<b>Test GLAM</b>');
      record = { id: '123', ...data, screenshot: true, state: 'answered', reply: 'Përgjigjja në shqip.', updated: Date.now() };
      return reply({ id: '123', reply: 'Kërkesa u regjistrua.' }, 201);
    }
    return reply({ requests: record ? [record] : [], hasMore: false, settings: { daily_micros: 0, revision: 0, paused: false },
      usage: { calls: 0, reserved_micros: 0, estimated_micros: 0 }, events: [] });
  }
  const file = new Map([['/staff/support/', ['index.html', 'text/html']],
    ['/staff/support/support.js', ['support.js', 'text/javascript']],
    ['/staff/support/support.css', ['support.css', 'text/css']],
    ['/staff/support/quick-help.json', ['quick-help.json', 'application/json']]]).get(url.pathname);
  if (!file) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': file[1] });
  res.end(readFileSync(resolve(root, file[0])));
});
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.GLAM_CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 2 });
    page.setDefaultTimeout(8000);
    await page.goto(base + '/staff/support/');
    await page.getByRole('button', { name: 'Dërgo kërkesën' }).waitFor();
    await page.locator('#quick-help summary').click();
    await page.getByText(/Hap produktin te katalogu/).first().waitFor();
    await page.getByLabel('Titulli').fill('<b>Test GLAM</b>');
    await page.getByLabel('Përshkrimi').fill('Provë në telefon.');
    await page.getByLabel('Pamje ekrani').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
    await page.getByRole('button', { name: 'Dërgo kërkesën' }).click();
    await page.getByText('Kërkesa u regjistrua.', { exact: true }).waitFor();
    await page.getByText('<b>Test GLAM</b>', { exact: false }).click();
    await page.getByText('Përgjigjja në shqip.').waitFor();
    assert.equal(await page.locator('#requests b').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(base + '/staff/support/?owner=1');
    await page.getByText('Kjo faqe është vetëm për pronarin.').waitFor();
    assert.equal(await page.locator('#owner-tools').isVisible(), false);
    ownerMode = true;
    await page.goto(base + '/staff/support/?owner=1');
    await page.getByRole('button', { name: 'Ndalo përpunimin' }).waitFor();
    await page.getByRole('button', { name: 'Ndalo përpunimin' }).click();
    await page.getByText('Konfigurimi u ruajt.').waitFor();
    await page.locator('#support-language').selectOption('en');
    await page.getByRole('heading', { name: 'Owner dashboard' }).waitFor();
    await page.getByRole('button', { name: 'Pause processing' }).waitFor();
    await page.goto(base + '/staff/support/');
    await page.getByRole('button', { name: 'Submit request' }).waitFor();
    await page.getByLabel('Title', { exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.locator('#quick-help summary').click();
    await page.getByText(/Open the product in the catalog/).waitFor();
    await page.locator('#support-language').selectOption('sq');
    await page.getByRole('button', { name: 'Dërgo kërkesën' }).waitFor();
    console.log('Chromium mobile UI passed: screenshot, submission, history, text rendering, owner separation and pause.');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

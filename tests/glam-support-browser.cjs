const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const assert = require('node:assert/strict');
const http = require('node:http');
const root = process.env.GLAM_SUPPORT_ASSET_ROOT || resolve(__dirname, '../glam/staff/support');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAF0lEQVR4nGP8z0AaYCJR/aiGUQ1DSAMAQC4BH2bjRnMAAAAASUVORK5CYII=','base64');
let record;
let ownerMode = false;
let ownerLocks = 0;
let ownerHeartbeats = 0;
const browserPin = '8642';
const created = Date.UTC(2026, 6, 24, 15, 20);
const receipt = 'Kërkesa u regjistrua. Përgjigjja dhe statusi do të shfaqen këtu.';
const event = { kind: 'owner_revise', detail: 'Shënim i ruajtur', created };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const reply = (body, status = 200, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  };
  async function readBody() {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks));
  }
  if (url.pathname === '/staff/api/support' || url.pathname === '/staff/api/support-owner') {
    if (url.searchParams.has('role')) return reply({ owner: ownerMode });
    const dashboard = url.pathname.endsWith('-owner');
    if (dashboard && !ownerMode) return reply({ error: 'Kjo faqe është vetëm për pronarin.' }, 403);
    if (dashboard) {
      if (req.method === 'POST' && url.searchParams.has('unlock')) {
        const { pin } = await readBody();
        if (pin !== browserPin) return reply({ error: 'Incorrect PIN.' }, 403);
        return reply({ ok: true }, 200, {
          'Set-Cookie': 'fixture-owner=valid; Path=/; HttpOnly; SameSite=Strict',
          'x-glam-owner-idle-ms': '900000'
        });
      }
      if (req.method === 'POST' && url.searchParams.has('lock')) {
        ownerLocks++;
        return reply({ ok: true }, 200, { 'Set-Cookie': 'fixture-owner=; Path=/; Max-Age=0' });
      }
      if (!req.headers.cookie?.includes('fixture-owner=valid')) {
        return reply({ error: 'Owner PIN required', pinRequired: true }, 423);
      }
      res.setHeader('x-glam-owner-idle-ms', '900000');
      if (url.searchParams.has('activity')) {
        ownerHeartbeats++;
        return reply({ ok: true });
      }
      if (url.searchParams.has('id')) return reply({ events: [event] });
    }
    if (req.method === 'POST') {
      const data = await readBody();
      if (dashboard) {
        assert.equal(data.action, 'settings');
        return reply({ ok: true });
      }
      assert.equal(data.screenshot.mime, 'image/jpeg');
      assert.equal(data.subject, '<b>Test GLAM</b>');
      record = { id: '123', ...data, screenshot: true, state: 'answered', reply: 'Përgjigjja në shqip.', proposal: 'Propozim i ruajtur', updated: created };
      return reply({ id: '123', reply: receipt }, 201);
    }
    return reply({ requests: record ? [record] : [], hasMore: false, settings: { daily_micros: 0, revision: 0, paused: false },
      usage: { calls: 0, reserved_micros: 0, estimated_micros: 0 }, events: dashboard ? [event] : [] });
  }
  if (url.pathname === '/staff/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(readFileSync(resolve(root, '../index.html')));
    return;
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
  let browser;
  async function unlockDashboard(page, language = 'sq') {
    await page.locator('#owner-pin').waitFor();
    await page.getByLabel(language === 'en' ? 'Owner PIN' : 'PIN i pronarit').fill(browserPin);
    await page.getByRole('button', { name: language === 'en' ? 'Unlock' : 'Hap panelin' }).click();
    await page.locator('#workspace').waitFor();
    assert.equal(await page.locator('#owner-pin-value').inputValue(), '');
  }
  try {
    browser = await chromium.launch({ executablePath: process.env.GLAM_CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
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
    await page.getByText(receipt, { exact: true }).waitFor();
    await page.locator('#support-language').selectOption('en');
    await page.getByText('Request received. The reply and status will appear here.', { exact: true }).waitFor();
    await page.getByText(/Answered · Technical issue/).waitFor();
    await page.getByText(/Open the product in the catalog/).waitFor();
    await page.locator('#support-language').selectOption('sq');
    await page.getByText('<b>Test GLAM</b>', { exact: false }).click();
    await page.getByText('Përgjigjja në shqip.').waitFor();
    assert.equal(await page.locator('#requests b').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.goto(base + '/staff/support/?owner=1');
    await page.getByText('Kjo faqe është vetëm për pronarin.').waitFor();
    assert.equal(await page.locator('#owner-tools').isVisible(), false);
    assert.equal(await page.locator('#owner-pin').isVisible(), false);
    await page.locator('#support-language').selectOption('en');
    await page.getByText('This page is for the owner only.').waitFor();
    await page.locator('#support-language').selectOption('sq');
    ownerMode = true;
    await page.goto(base + '/staff/support/?owner=1');
    await page.getByLabel('PIN i pronarit').fill('0000');
    await page.getByRole('button', { name: 'Hap panelin' }).click();
    await page.getByText('PIN i pasaktë.').waitFor();
    assert.equal(await page.locator('#owner-pin-value').inputValue(), '');
    assert.equal(await page.locator('#workspace').isVisible(), false);
    await page.locator('#support-language').selectOption('en');
    await page.getByText('Incorrect PIN.').waitFor();
    await page.getByLabel('Owner PIN').waitFor();
    await page.locator('#support-language').selectOption('sq');
    await unlockDashboard(page);
    await page.getByRole('button', { name: 'Ndalo përpunimin' }).waitFor();
    await page.locator('#support-language').selectOption('en');
    await page.getByRole('heading', { name: 'Owner dashboard' }).waitFor();
    await page.locator('#settings input').fill('1');
    await page.locator('#requests summary').click();
    const timeline = page.locator('#requests ol');
    await timeline.getByText(/Revised by owner · Shënim i ruajtur/).waitFor();
    assert.match(await page.locator('#global-events').innerText(), /Revised by owner · Shënim i ruajtur/);
    assert.match(await page.locator('#usage').innerText(), /Today.*calls.*estimated cost/);
    await page.getByLabel('Note or revised proposal').fill('Owner draft');
    await page.locator('#support-language').selectOption('sq');
    assert.equal(await page.locator('#settings input').inputValue(), '1');
    assert.equal(await page.getByLabel('Shënimi ose propozimi i rishikuar').inputValue(), 'Owner draft');
    await timeline.getByText(/Rishikuar nga pronari · Shënim i ruajtur/).waitFor();
    assert.match(await page.locator('#global-events').innerText(), /Rishikuar nga pronari · Shënim i ruajtur/);
    assert.match(await page.locator('#usage').innerText(), /Sot.*thirrje.*kosto e vlerësuar/);
    await page.getByText('Përgjigjja në shqip.').waitFor();
    await page.locator('.reply').getByText('Propozim i ruajtur', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.locator('#settings input').fill('0');
    await page.getByRole('button', { name: 'Ndalo përpunimin' }).waitFor();
    await page.getByRole('button', { name: 'Ndalo përpunimin' }).click();
    await page.getByText('Konfigurimi u ruajt.').waitFor();
    await page.locator('#support-language').selectOption('en');
    await page.getByRole('heading', { name: 'Owner dashboard' }).waitFor();
    await page.getByRole('button', { name: 'Pause processing' }).waitFor();
    await page.getByText('Settings saved.').waitFor();
    await page.goto(base + '/staff/support/');
    await page.getByRole('button', { name: 'Submit request' }).waitFor();
    await page.getByLabel('Title', { exact: true }).waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en');
    await page.locator('#quick-help summary').click();
    await page.getByText(/Open the product in the catalog/).waitFor();
    await page.locator('#support-language').selectOption('sq');
    await page.getByRole('button', { name: 'Dërgo kërkesën' }).waitFor();
    await page.getByLabel('Tema').selectOption('upload');
    await page.getByLabel('Titulli').fill('Draft');
    await page.getByLabel('Përshkrimi').fill('Unsaved report');
    await page.getByLabel('Pamje ekrani').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
    await page.evaluate(() => { window.languageSwitchSentinel = true; });
    await page.locator('#support-language').selectOption('en');
    await page.getByRole('button', { name: 'Submit request' }).waitFor();
    assert.equal(await page.evaluate(() => window.languageSwitchSentinel), true);
    await page.getByRole('combobox', { name: 'Language' }).waitFor();
    assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), 'Draft');
    assert.equal(await page.getByLabel('Description').inputValue(), 'Unsaved report');
    assert.equal(await page.getByLabel('Topic').inputValue(), 'upload');
    assert.equal(await page.getByLabel('Screenshot (optional)').evaluate(el => el.files[0].name), 'test.png');
    await page.locator('#support-language').selectOption('sq');
    assert.equal(await page.getByLabel('Titulli').inputValue(), 'Draft');
    await page.locator('#support-language').selectOption('en');
    await page.reload();
    await page.getByRole('button', { name: 'Submit request' }).waitFor();

    const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    for (const [testPage, nav, fontSize] of [[page, '#mobileNav', '11px'], [desktop, '#desktopNav', '12px']]) {
      await testPage.goto(base + '/staff/');
      const support = testPage.locator(nav).getByRole('link', { name: 'Support' });
      const style = await support.evaluate(link => {
        const button = link.parentElement.querySelector('button');
        const { backgroundColor, borderTopColor, fontSize } = getComputedStyle(link);
        return { backgroundColor, borderTopColor, fontSize,
          compact: link.getBoundingClientRect().height < button.getBoundingClientRect().height };
      });
      assert.equal(style.backgroundColor, 'rgb(59, 45, 52)');
      assert.equal(style.borderTopColor, 'rgb(139, 105, 108)');
      assert.equal(style.fontSize, fontSize);
      assert.equal(style.compact, true);
      const catalogHeading = await testPage.locator('#pageTitle').evaluate(node => {
        const { fontFamily, fontSize } = getComputedStyle(node);
        return { fontFamily, fontSize };
      });
      await support.click();
      await testPage.locator('#support-language').waitFor();
      const supportHeading = await testPage.locator('#title').evaluate(node => {
        const { fontFamily, fontSize } = getComputedStyle(node);
        return { fontFamily, fontSize };
      });
      assert.equal(supportHeading.fontFamily, catalogHeading.fontFamily);
      if (testPage === page) assert.equal(supportHeading.fontSize, '23px');
      else assert.deepEqual(supportHeading, catalogHeading);
      assert.equal(await testPage.locator('#new-request button[type="submit"]').evaluate(node => getComputedStyle(node).fontSize), '12px');
      assert.equal(await testPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await desktop.goto(base + '/staff/support/?owner=1');
    await unlockDashboard(desktop);
    await desktop.getByRole('button', { name: 'Ndalo përpunimin' }).waitFor();
    await desktop.locator('#support-language').selectOption('en');
    await desktop.getByRole('heading', { name: 'Owner dashboard' }).waitFor();
    assert.match(await desktop.locator('#global-events').innerText(), /Revised by owner/);
    assert.equal(await desktop.locator('#title').evaluate(node => getComputedStyle(node).fontSize), '36px');
    assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const noStorage = await browser.newPage({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });
    await noStorage.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Disabled', 'SecurityError'); } });
    });
    await noStorage.clock.install();
    await noStorage.goto(base + '/staff/support/?owner=1');
    await noStorage.getByRole('heading', { name: 'Paneli i pronarit' }).waitFor();
    await noStorage.locator('#support-language').selectOption('en');
    await noStorage.getByRole('heading', { name: 'Owner dashboard' }).waitFor();
    await unlockDashboard(noStorage, 'en');
    await noStorage.getByRole('button', { name: 'Pause processing' }).waitFor();
    assert.equal(await noStorage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await noStorage.locator('#title').evaluate(node => getComputedStyle(node).fontSize), '23px');
    assert.ok(await noStorage.locator('#support-language').evaluate(node => node.getBoundingClientRect().height) >= 32);
    await noStorage.clock.fastForward(31_000);
    const touch = noStorage.waitForResponse(response => response.url().includes('?activity=1'));
    await noStorage.locator('#title').tap();
    assert.equal((await touch).status(), 200);
    assert.equal(ownerHeartbeats, 1);
    await noStorage.clock.fastForward(890_000);
    assert.equal(await noStorage.locator('#workspace').isVisible(), true);
    await noStorage.clock.fastForward(15_000);
    await noStorage.getByLabel('Owner PIN').waitFor();
    assert.equal(await noStorage.locator('#requests').textContent(), '');
    assert.equal(await noStorage.locator('#global-events').textContent(), '');
    await noStorage.locator('#support-language').selectOption('sq');
    assert.equal(await noStorage.locator('#usage').textContent(), '');
    await unlockDashboard(noStorage);
    const revoked = noStorage.waitForResponse(response => response.url().includes('?lock=1'));
    await noStorage.getByRole('button', { name: 'Kyç panelin' }).click();
    assert.equal((await revoked).status(), 200);
    assert.equal(ownerLocks, 1);
    await noStorage.reload();
    await noStorage.getByLabel('PIN i pronarit').waitFor();
    assert.equal(await noStorage.locator('#workspace').isVisible(), false);
    console.log('Chromium passed EN/AL PIN flows, idle and manual lock, activity, staff authorization, drafts, history, blocked storage, and 320/390/1280px layouts.');
  } finally { await browser?.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });

import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { database } from './test-database.mjs';
import worker, { labOrigin } from './worker.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
  ? join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright')
  : 'playwright');
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
});
after(() => browser?.close());

for (const [label, width, height] of [['desktop', 1360, 850], ['mobile', 390, 844]]) {
  test(label + ' dashboard previews, applies stock updates, and resets fixture', async () => {
    const env = { TEST_DB: database(), ACCESS_AUD: 'test', OWNER_EMAIL: 'owner@example.test' };
    const pending = [];
    const ctx = {
      access: { aud: env.ACCESS_AUD, getIdentity: async () => ({ email: env.OWNER_EMAIL }) },
      waitUntil: p => pending.push(p)
    };
    const page = await browser.newPage({ viewport: { width, height }, isMobile: label === 'mobile', hasTouch: label === 'mobile' });
    try {
      await page.route('**/*', async route => {
        if (!route.request().url().startsWith(labOrigin + '/')) return route.abort();
        const incoming = route.request();
        const req = new Request(incoming.url(), { method: incoming.method(), headers: await incoming.allHeaders(), body: incoming.postData() ?? undefined });
        const res = await worker.fetch(req, env, ctx);
        await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
      });
      await page.goto(labOrigin);
      await page.getByText('Owner verified').waitFor();
      await page.getByText('Restocked 1', { exact: true }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.getByText('Edit mock input').click();
      const textarea = page.getByRole('textbox', { name: 'Mock POS records (JSON)' });
      const records = JSON.parse(await textarea.inputValue());
      records[2].color = 'Black';
      await textarea.fill(JSON.stringify(records));
      assert.ok(await page.getByRole('button', { name: 'Run mock sync' }).isDisabled());
      await page.getByRole('button', { name: 'Refresh preview' }).click();
      await page.getByText('Conflicts 1', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Run mock sync' }).click();
      await page.getByText('Mock synchronization complete. Revision 1.').waitFor();
      await page.locator('#inventory').getByText(/Stock 7/).waitFor();
      await page.locator('#history summary').first().click();
      await page.locator('#history').getByText(/0 → 7 · Restocked/).waitFor();
      page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: 'Reset mock stock' }).click();
      await page.getByText('Mock stock restored. Revision 2.').waitFor();
      await page.locator('#inventory').getByText(/Stock 5/).waitFor();
      assert.deepEqual(env.TEST_DB.raw.prepare('SELECT quantity FROM mock_inventory ORDER BY barcode').all().map(r => r.quantity), [5, 0, 3]);
    } finally {
      await page.close();
      await Promise.all(pending);
    }
  });
}

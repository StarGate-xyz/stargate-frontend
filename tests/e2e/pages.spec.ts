import { createInvoice, expect, expectAccessible, expectNoSidewaysScroll, ledger, signUp, test } from './helpers';

const PUBLIC = ['/', '/docs', '/register', '/login', '/reset', '/terms', '/privacy', '/no-such-page'];

for (const colorScheme of ['light', 'dark'] as const) {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 360, height: 740 }]) {
    test.describe(`${colorScheme} at ${viewport.width}px`, () => {
      test.use({ colorScheme, viewport });

      test('public pages are accessible and fit', async ({ page }) => {
        for (const path of PUBLIC) {
          await page.goto(path);
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
          await expectAccessible(page);
          await expectNoSidewaysScroll(page);
        }
      });

      test('dashboard and checkout are accessible and fit', async ({ page }) => {
        await signUp(page);
        const open = await createInvoice(page, { amount_usdc: '922337203685.4775807', reference: 'x'.repeat(100), description: 'W'.repeat(120) });
        const paid = await createInvoice(page);
        await ledger(page.request, paid.id, { status: 'paid' });
        await page.request.post('/api/v1/webhooks', { data: { url: `https://example.com/${'long'.repeat(40)}`, events: ['invoice.paid'] } });
        await page.request.post('/api/v1/api-keys', { data: { name: 'Server' } });
        for (const path of ['', '/invoices', '/invoices/new', `/invoices/${open.id}`, `/invoices/${paid.id}`, '/developers', '/settings']) {
          await page.goto(`/dashboard${path}`);
          await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
          await expect(page.getByText('Loading')).toHaveCount(0);
          await expectAccessible(page);
          await expectNoSidewaysScroll(page);
        }
        for (const { id } of [open, paid]) {
          await page.goto(`/pay/${id}`);
          await expect(page.getByText('Payment to').or(page.getByRole('heading', { name: 'Paid' }))).toBeVisible();
          for (const summary of await page.locator('summary').all()) await summary.click();
          await expectAccessible(page);
          await expectNoSidewaysScroll(page);
        }
      });
    });
  }
}

test('security headers', async ({ request }) => {
  const page = await request.get('/');
  const headers = page.headers();
  const policy = headers['content-security-policy'] ?? '';
  expect(page.status()).toBe(200);
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain('https://horizon-testnet.stellar.org');
  expect(policy).not.toMatch(/unsafe-(inline|eval)/);
  expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin' });
  expect(headers['strict-transport-security']).toContain('max-age=');
  const nonce = /'nonce-([^']+)'/.exec(policy)?.[1];
  expect((await request.get('/')).headers()['content-security-policy']).not.toContain(nonce);
  expect((await request.get('/no-such-page')).status()).toBe(404);
});

test('checkout works with the keyboard alone', async ({ page }) => {
  await signUp(page);
  const { id } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await expect(page.getByRole('button', { name: 'Pay with Freighter' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  for (let i = 0; i < 2; i++) await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Pay with Freighter' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Freighter was not found')).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('checkout offers the wallet that works without an extension first', async ({ page }) => {
    await signUp(page);
    await page.goto(`/pay/${(await createInvoice(page)).id}`);
    await expect(page.getByRole('button', { name: /^Pay with/ })).toHaveText(['Pay with Albedo', 'Pay with Freighter']);
  });
});

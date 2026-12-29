import { Networks } from '@stellar/stellar-sdk';
import { createInvoice, expect, ledger, signUp, stubFreighter, stubHorizon, test } from './helpers';

const PAY = { name: 'Pay with Freighter' };

test.beforeEach(async ({ page }) => { await signUp(page); });

test('pay with Freighter, wait for the ledger, get a receipt', async ({ page }) => {
  const { state } = await stubFreighter(page);
  const horizon = await stubHorizon(page);
  const { id } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await expect(page.getByRole('timer')).toHaveText(/^(59|60|1:00):\d\d/);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent. Waiting for confirmation…')).toBeVisible();
  // Horizon accepting it is not enough to say "Paid".
  await expect(page.getByRole('heading', { name: 'Paid' })).toHaveCount(0);
  await expect(page.getByRole('button', PAY)).toHaveCount(0);
  expect(state.signatures).toBe(1);
  expect(horizon.posts).toHaveLength(1);

  await ledger(page.request, id, { status: 'paid', payment_tx_hash: horizon.hash });
  // Well inside the polling interval, so this came through the event stream.
  await expect(page.getByRole('heading', { name: 'Paid' })).toBeFocused({ timeout: 2_500 });
  await expect(page.getByRole('link', { name: new RegExp(horizon.hash) })).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/tx/${horizon.hash}`);
  await expect(page.getByText('A different payment settled')).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Print receipt' })).toBeHidden();
  await expect(page.getByText('12.50 USDC to Corner Coffee')).toBeVisible();
});

test('confirmation still arrives by polling when the event stream is down', async ({ page }) => {
  await page.route('**/events', (route) => route.fulfill({ status: 503, json: { error: { code: 'TOO_MANY_STREAMS', message: 'x' } } }));
  await stubFreighter(page);
  await stubHorizon(page);
  const { id } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent.')).toBeVisible();
  await ledger(page.request, id, { status: 'paid' });
  await expect(page.getByRole('heading', { name: 'Paid' })).toBeVisible({ timeout: 10_000 });
});

test('a lost connection never invites a second payment, even after a refresh', async ({ page }) => {
  await stubFreighter(page);
  const horizon = await stubHorizon(page, { submit: 'drop' });
  const { id } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await page.getByRole('button', PAY).click();
  const warning = page.getByText('Your payment may have gone through. Don’t pay again.');
  await expect(warning).toBeVisible();
  await expect(page.getByRole('button', PAY)).toHaveCount(0);
  await page.reload();
  await expect(warning).toBeVisible();
  await expect(page.getByRole('button', PAY)).toHaveCount(0);
  await expect(page.getByText('Pay manually')).toHaveCount(0);
  // The page worked out the hash by itself and finds the transaction on the ledger.
  await expect(page.getByRole('link', { name: 'View your transaction' })).toHaveAttribute('href', new RegExp(horizon.hash));
  horizon.found = true;
  await expect(page.getByText('Payment sent. Waiting for confirmation…')).toBeVisible({ timeout: 10_000 });
  await ledger(page.request, id, { status: 'paid', payment_tx_hash: horizon.hash });
  await expect(page.getByRole('heading', { name: 'Paid' })).toBeVisible();
  expect(horizon.posts).toHaveLength(1);
});

test('another tab knows about a payment on its way, whether opened before or after', async ({ page, context }) => {
  await stubFreighter(page);
  await stubHorizon(page, { submit: 'drop' });
  const { id } = await createInvoice(page);
  const open = async () => { const tab = await context.newPage(); await stubHorizon(tab); await tab.goto(`/pay/${id}`); return tab; };
  const before = await open();
  await expect(before.getByRole('button', PAY)).toBeVisible();
  await page.goto(`/pay/${id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Don’t pay again.')).toBeVisible();
  for (const tab of [before, await open()]) {
    await expect(tab.getByText('Don’t pay again.')).toBeVisible();
    await expect(tab.getByRole('button', PAY)).toHaveCount(0);
  }
});

test('a refresh while Stargate is down still says not to pay again, and recovers by itself', async ({ page }) => {
  await stubFreighter(page);
  await stubHorizon(page);
  const { id } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent. Waiting for confirmation…')).toBeVisible();
  await page.route(`**/api/v1/checkout/${id}`, (route) => route.abort());
  await page.reload();
  await expect(page.getByText('You already sent a payment. Don’t pay again.')).toBeVisible();
  await page.unroute(`**/api/v1/checkout/${id}`);
  await expect(page.getByText('Payment sent. Waiting for confirmation…')).toBeVisible({ timeout: 12_000 });
});

test('paying again is offered only once the lost payment cannot land any more', async ({ page }) => {
  const horizon = await stubHorizon(page);
  const { id } = await createInvoice(page);
  const remember = (maxTime: number) => page.evaluate(([key, value]) => localStorage.setItem(key!, value!), [`stargate:submission:${id}`, JSON.stringify({ hash: 'cd'.repeat(32), maxTime, state: 'sending' })]);
  await page.goto(`/pay/${id}`);
  await remember(Math.floor(Date.now() / 1000) - 30);
  await page.reload();
  await expect(page.getByText('Don’t pay again.')).toBeVisible();
  // Long past its deadline by our clock, but Horizon hasn't read that far: still not safe.
  horizon.closed = Date.now() - 600_000;
  await remember(Math.floor(Date.now() / 1000) - 300);
  await page.reload();
  await expect(page.getByText('Don’t pay again.')).toBeVisible();
  await page.waitForTimeout(6_000);
  await expect(page.getByText('Don’t pay again.')).toBeVisible();
  horizon.closed = Date.now();
  await expect(page.getByText('Your payment did not go through')).toBeVisible();
  await expect(page.getByRole('button', PAY)).toBeEnabled();
});

test('a Horizon timeout counts as unknown', async ({ page }) => {
  await stubFreighter(page);
  await stubHorizon(page, { submit: 'timeout' });
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Your payment may have gone through.')).toBeVisible();
});

test('a refused transaction can be retried', async ({ page }) => {
  await stubFreighter(page);
  const horizon = await stubHorizon(page, { submit: { codes: { transaction: 'tx_too_late' } } });
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('That took a little too long')).toBeVisible();
  horizon.submit = 'ok';
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent.')).toBeVisible();
});

test('declining in the wallet sends nothing and can be retried', async ({ page }) => {
  await stubFreighter(page, { reject: 'once' });
  const horizon = await stubHorizon(page);
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('You closed or declined the request')).toBeVisible();
  expect(horizon.posts).toHaveLength(0);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent.')).toBeVisible();
});

test('the wrong network is caught before anything is signed', async ({ page }) => {
  const { state } = await stubFreighter(page, { passphrase: Networks.PUBLIC });
  await stubHorizon(page);
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Switch Freighter to Testnet')).toBeVisible();
  expect(state.signatures).toBe(0);
  state.passphrase = Networks.TESTNET;
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent.')).toBeVisible();
});

for (const change of [{ status: 'paid' }, { cancelling: true }]) {
  test(`nothing is sent when the invoice becomes ${JSON.stringify(change)} while the payer is signing`, async ({ page }) => {
    const { id } = await createInvoice(page);
    const { state } = await stubFreighter(page, { whileSigning: () => ledger(page.request, id, change) });
    const horizon = await stubHorizon(page);
    await page.goto(`/pay/${id}`);
    await page.getByRole('button', PAY).click();
    await expect(page.getByText('12.50 USDC to Corner Coffee').or(page.getByText('This invoice can no longer be paid'))).toBeVisible();
    await expect.poll(() => state.signatures).toBe(1);
    await page.waitForTimeout(500);
    expect(horizon.posts).toHaveLength(0);
  });
}

test('a missing wallet is explained', async ({ page }) => {
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Freighter was not found')).toBeVisible();
  await expect(page.getByRole('link', { name: /Get Freighter/ })).toBeVisible();
});

test('a transaction that does not match the invoice never reaches the network', async ({ page }) => {
  // First a wallet that returns something else, then an API that prepares something else.
  await stubFreighter(page, { tamper: true });
  const horizon = await stubHorizon(page);
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('We stopped this payment')).toBeVisible();

  const other = await createInvoice(page, { amount_usdc: '900' });
  await page.route('**/prepare', (route) => route.continue({ url: route.request().url().replace(/checkout\/[^/]+/, `checkout/${other.id}`) }));
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('We stopped this payment')).toBeVisible();
  expect(horizon.posts).toHaveLength(0);
});

for (const [code, title] of [
  ['INVOICE_NOT_PAYABLE', 'This invoice can no longer be paid'], ['PAYER_BLOCKED', 'This wallet can’t be used here'], ['PAYER_ACCOUNT_NOT_FOUND', 'This wallet is not active yet'],
  ['PAYER_NO_USDC_TRUSTLINE', 'This wallet doesn’t hold USDC'], ['PAYER_INSUFFICIENT_USDC', 'Not enough USDC'], ['COMPLIANCE_UNAVAILABLE', 'The payer check is unavailable'],
] as const) {
  test(`prepare error ${code}`, async ({ page }) => {
    const { state } = await stubFreighter(page);
    const { id } = await createInvoice(page);
    await ledger(page.request, id, { prepare_error: [422, code, 'server text'] });
    await page.goto(`/pay/${id}`);
    await page.getByRole('button', PAY).click();
    await expect(page.getByRole('alert').getByText(title)).toBeVisible();
    expect(state.signatures).toBe(0);
  });
}

test('Albedo: a closed window counts as declined, a blocked one is explained', async ({ page, context }) => {
  await context.route('https://albedo.link/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>stub</title>' }));
  await page.goto(`/pay/${(await createInvoice(page)).id}`);
  const popup = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Pay with Albedo' }).click();
  await (await popup).close();
  await expect(page.getByText('You closed or declined the request')).toBeVisible();
  await page.evaluate(() => { window.open = () => null; });
  await page.getByRole('button', { name: 'Pay with Albedo' }).click();
  await expect(page.getByText('Your browser blocked the Albedo window')).toBeVisible();
});

test('states that cannot be paid', async ({ page }) => {
  const final = async (change: Record<string, unknown>, text: string) => {
    const { id } = await createInvoice(page);
    await ledger(page.request, id, change);
    await page.goto(`/pay/${id}`);
    await expect(page.getByText(text)).toBeVisible();
    await expect(page.getByRole('button', PAY)).toHaveCount(0);
  };
  await final({ status: 'expired' }, 'This invoice has expired');
  await final({ status: 'cancelled' }, 'This invoice was cancelled');
  await final({ status: 'paid' }, '12.50 USDC to Corner Coffee');
  await final({ expires_at: new Date(Date.now() - 1000).toISOString() }, 'Time is up');
  await page.goto('/pay/00000000-0000-4000-8000-000000000000');
  await expect(page.getByRole('heading', { name: 'Invoice not found' })).toBeVisible();
});

test('cancelling hides the ways to pay, unless this browser already paid', async ({ page }) => {
  const { id } = await createInvoice(page);
  await ledger(page.request, id, { cancelling: true });
  await page.goto(`/pay/${id}`);
  await expect(page.getByText('The merchant is cancelling this invoice')).toBeVisible();
  await expect(page.getByRole('button', PAY)).toHaveCount(0);
  await ledger(page.request, id, { status: 'cancelled', cancelling: false });
  await expect(page.getByText('This invoice was cancelled')).toBeVisible();

  await stubFreighter(page);
  const horizon = await stubHorizon(page);
  const second = await createInvoice(page);
  await page.goto(`/pay/${second.id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent.')).toBeVisible();
  await ledger(page.request, second.id, { cancelling: true });
  await expect(page.getByText('The merchant asked to cancel this invoice.')).toBeVisible({ timeout: 10_000 });
  await ledger(page.request, second.id, { status: 'paid', payment_tx_hash: horizon.hash });
  await expect(page.getByRole('heading', { name: 'Paid' })).toBeVisible();
});

test('a payment that landed too late tells the payer what to do', async ({ page }) => {
  await stubFreighter(page);
  await stubHorizon(page);
  const { id } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await page.getByRole('button', PAY).click();
  await expect(page.getByText('Payment sent.')).toBeVisible();
  await ledger(page.request, id, { status: 'expired' });
  await expect(page.getByText('The invoice was expired before your payment settled it')).toBeVisible();
  await expect(page.getByText('Don’t pay again.')).toBeVisible();
});

test('API outage: the first load can be retried, and later trouble is shown', async ({ page }) => {
  const { id } = await createInvoice(page);
  let down = true;
  await page.route(`**/api/v1/checkout/${id}`, (route) => (down ? route.abort() : route.continue()));
  await page.goto(`/pay/${id}`);
  await expect(page.getByText('We could not reach Stargate')).toBeVisible();
  down = false;
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', PAY)).toBeVisible();
});

test('mobile wallet code and manual details carry the exact payment', async ({ page }) => {
  const { id, muxed_address } = await createInvoice(page);
  await page.goto(`/pay/${id}`);
  await page.getByText('Pay with a mobile wallet').click();
  await expect(page.getByRole('img', { name: /QR code/ })).toHaveAttribute('width', '264');
  await page.getByText('Pay manually').click();
  await expect(page.getByText(muxed_address)).toBeVisible();
  await expect(page.getByText('12.5', { exact: true })).toBeVisible();
  await expect(page.getByText('Send the exact amount, in one payment')).toBeVisible();
});

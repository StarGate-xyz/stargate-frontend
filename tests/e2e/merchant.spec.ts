import { Keypair } from '@stellar/stellar-sdk';
import { createInvoice, expect, ISSUER, ledger, PASSWORD, signUp, test } from './helpers';

test('a new merchant gets from sign-up to a shareable invoice', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Create your first course' }).first().click();
  await page.getByLabel('Your name or tutoring school').fill('Corner Coffee');
  await page.getByLabel('Email').fill(`e2e${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL('/register');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  // The recovery code has to be acknowledged before moving on.
  await expect(page.getByRole('heading', { name: 'Save your recovery code' })).toBeFocused();
  const code = await page.getByTestId('secret').innerText();
  await page.getByRole('button', { name: 'Copy' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(code);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page.getByLabel('I saved it somewhere safe').check();
  await page.getByRole('button', { name: 'Continue' }).click();

  // The session is not readable from scripts.
  await expect(page).toHaveURL('/dashboard/courses/new');
  expect(await page.evaluate(() => document.cookie + JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain('sg_session');
  expect((await context.cookies()).find((c) => c.name === 'sg_session')?.httpOnly).toBe(true);

  // Onboarding, including an account that can't receive USDC yet.
  await page.getByRole('link', { name: 'Set payout address' }).click();
  await page.getByLabel('Stellar address').fill(ISSUER);
  await page.locator('[name=password]').first().fill(PASSWORD);
  await page.getByRole('button', { name: 'Save address' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Add a USDC trustline' })).toBeVisible();
  await page.getByLabel('Stellar address').fill(Keypair.random().publicKey());
  await page.locator('[name=password]').first().fill('not my password');
  await page.getByRole('button', { name: 'Save address' }).click();
  await expect(page.getByText('That password is incorrect.')).toBeVisible();
  await expect(page).toHaveURL('/dashboard/settings');
  await page.locator('[name=password]').first().fill(PASSWORD);
  await page.getByRole('button', { name: 'Save address' }).click();
  await expect(page.getByRole('link', { name: 'Create your first course' })).toBeVisible();
  await page.goto('/dashboard/invoices');
  await page.getByRole('link', { name: 'Create your first invoice' }).click();

  // The form explains bad amounts without calling the API.
  await page.getByLabel('Amount in USDC').fill('1,000');
  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page.getByText('no thousands separator')).toBeVisible();
  await expect(page.getByLabel('Amount in USDC')).toBeFocused();
  await page.getByLabel('Amount in USDC').fill('1000.5');
  await page.getByLabel('Description').fill('Beans');
  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page.getByRole('heading', { name: '1,000.50 USDC' })).toBeVisible();
  await page.getByRole('button', { name: 'Copy link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toMatch(/^http:\/\/localhost:\d+\/pay\/[0-9a-f-]{36}$/);

  await page.goto(link);
  await expect(page.getByText('Payment to Corner Coffee')).toBeVisible();
});

test('a double click creates one invoice', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard/invoices/new');
  await page.getByLabel('Amount in USDC').fill('7');
  await page.getByRole('button', { name: 'Create invoice' }).dblclick();
  await expect(page.getByRole('heading', { name: '7.00 USDC' })).toBeVisible();
  const { invoices } = (await (await page.request.get('/api/v1/invoices')).json()) as { invoices: unknown[] };
  expect(invoices).toHaveLength(1);
});

test('a retry after a dropped response does not create a second invoice', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard/invoices/new');
  let dropped = false;
  await page.route('**/api/v1/invoices', async (route) => {
    if (dropped) return route.continue();
    dropped = true;
    await route.fetch();
    return route.abort('connectionreset');
  });
  await page.getByLabel('Amount in USDC').fill('7');
  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page.getByText('We could not reach Stargate')).toBeVisible();
  await page.getByRole('button', { name: 'Create invoice' }).click();
  await expect(page.getByRole('heading', { name: '7.00 USDC' })).toBeVisible();
  const { invoices } = (await (await page.request.get('/api/v1/invoices')).json()) as { invoices: unknown[] };
  expect(invoices).toHaveLength(1);
});

test('login keeps your place, and refuses to send you elsewhere', async ({ page, context }) => {
  const { email } = await signUp(page);
  await context.clearCookies();
  await page.goto('/dashboard/invoices?status=paid');
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent('/dashboard/invoices?status=paid')}`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('wrong password');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Email or password is incorrect.')).toBeVisible();
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/dashboard/invoices?status=paid');

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL('/login');
  await page.goto('/login?next=//evil.example');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL('/dashboard');
});

test('an expired session goes to login', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'sg_session', value: 'stale', url: baseURL! }]);
  await page.goto('/dashboard/settings');
  await expect(page).toHaveURL('/login?next=%2Fdashboard%2Fsettings');
});

test('the recovery code resets a password and is replaced', async ({ page, context }) => {
  const { email, recovery_code } = await signUp(page);
  await context.clearCookies();
  await page.goto('/reset');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Recovery code').fill('nope');
  await page.getByLabel('New password').fill('a brand new password');
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page.getByText('Email or recovery code is incorrect.')).toBeVisible();
  await page.getByLabel('Recovery code').fill(recovery_code);
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page.getByRole('heading', { name: 'Your new recovery code' })).toBeVisible();
  expect(await page.getByTestId('secret').innerText()).not.toBe(recovery_code);
  await page.getByLabel('I saved it somewhere safe').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL('/dashboard');
});

test('a reset whose answer got lost points to the new password', async ({ page, context }) => {
  const { email, recovery_code } = await signUp(page);
  await context.clearCookies();
  await page.route('**/api/v1/auth/reset', async (route) => { await route.fetch(); await route.abort(); });
  await page.goto('/reset');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Recovery code').fill(recovery_code);
  await page.getByLabel('New password').fill('a brand new password');
  await page.getByRole('button', { name: 'Set new password' }).click();
  await expect(page.getByText('Your password may already be changed.')).toBeVisible();
});

test('an invoice keeps updating when the API is slower than the refresh interval', async ({ page }) => {
  await signUp(page);
  const { id } = await createInvoice(page);
  await ledger(page.request, id, { cancelling: true });
  await page.goto(`/dashboard/invoices/${id}`);
  await expect(page.getByText('Cancelling', { exact: true })).toBeVisible();
  await page.route(`**/api/v1/invoices/${id}`, async (route) => { await new Promise((ok) => setTimeout(ok, 5_000)); await route.continue(); });
  await ledger(page.request, id, { status: 'cancelled', cancelling: false });
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible({ timeout: 15_000 });
});

test('settings can replace the recovery code and rename the business', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard/settings');
  await page.getByLabel('Name', { exact: true }).fill('New Name Ltd');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(page.getByRole('banner').getByText('New Name Ltd')).toBeVisible();
  const section = page.getByRole('region', { name: 'Recovery code' });
  await section.getByLabel('Your password').fill('wrong password');
  await section.getByRole('button', { name: 'Get a new code' }).click();
  await expect(section.getByText('That password is incorrect.')).toBeVisible();
  await section.getByLabel('Your password').fill(PASSWORD);
  await section.getByRole('button', { name: 'Get a new code' }).click();
  await expect(section.getByTestId('secret')).toContainText('rc_');
  await section.getByLabel('I saved it somewhere safe').check();
  await section.getByRole('button', { name: 'Continue' }).click();
  await expect(section.getByTestId('secret')).toHaveCount(0);
});

test('invoices can be filtered, searched and paged by URL', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard/invoices');
  await expect(page.getByText('No invoices yet')).toBeVisible();
  for (let i = 0; i < 27; i++) await createInvoice(page, { reference: `order-${i}` });
  const paid = await createInvoice(page, { reference: 'settled-one' });
  await ledger(page.request, paid.id, { status: 'paid' });

  await page.goto('/dashboard/invoices');
  const rows = page.getByRole('main').getByRole('listitem');
  await expect(rows).toHaveCount(25);
  await page.getByRole('button', { name: 'Load more' }).click();
  await expect(rows).toHaveCount(28);
  await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);

  await page.getByLabel('Status').selectOption('paid');
  await expect(page).toHaveURL('/dashboard/invoices?status=paid');
  await expect(rows).toHaveCount(1);
  await page.getByLabel('Search').fill('nothing like this');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('No invoices match')).toBeVisible();
  await page.goBack();
  await expect(rows).toHaveCount(1);
  await expect(page.getByLabel('Status')).toHaveValue('paid');
});

test('cancelling asks first, shows the wait, then the result', async ({ page }) => {
  await signUp(page);
  const { id } = await createInvoice(page);
  await page.goto(`/dashboard/invoices/${id}`);
  await page.getByRole('button', { name: 'Cancel invoice' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await expect(page.getByText('Awaiting payment')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel invoice' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel invoice' }).click();
  await expect(page.getByText('Cancelling', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Copy link' })).toHaveCount(0);
  await ledger(page.request, id, { status: 'cancelled', cancelling: false });
  await expect(page.getByText('Cancelled', { exact: true })).toBeVisible({ timeout: 10_000 });
});

test('a payment that did not settle is explained', async ({ page }) => {
  await signUp(page);
  await createInvoice(page);
  const { id } = await createInvoice(page);
  await ledger(page.request, id, { payments: [{ tx_hash: 'ab'.repeat(32), payer: Keypair.random().publicKey(), amount_usdc: '12.0000000', outcome: 'amount_mismatch', ledger_closed_at: new Date().toISOString() }] });
  await page.goto('/dashboard');
  await expect(page.getByText('One payment needs your attention')).toBeVisible();
  await page.getByRole('link', { name: 'Review invoices' }).click();
  await expect(page.getByText('Showing invoices with a payment that didn’t settle them.')).toBeVisible();
  const rows = page.locator('main a[href^="/dashboard/invoices/"]:not([href$="/new"])');
  await expect(rows).toHaveCount(1);
  await rows.click();
  await expect(page).toHaveURL(new RegExp(id));
  await expect(page.getByText('Wrong amount')).toBeVisible();
  await expect(page.getByRole('link', { name: /View transaction/ })).toHaveAttribute('href', `https://stellar.expert/explorer/testnet/tx/${'ab'.repeat(32)}`);
});

test('API keys and webhooks', async ({ page }) => {
  await signUp(page);
  await page.goto('/dashboard/developers');
  await page.getByLabel('Key name').fill('Server <b>1</b>');
  await page.getByRole('button', { name: 'Create key' }).click();
  const key = await page.getByTestId('secret').innerText();
  expect(key).toMatch(/^sk_test_/);
  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('link', { name: 'Invoices' }).click();
  await expect(page.getByText(key)).toBeVisible();
  await page.getByLabel('I saved it').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(key)).toHaveCount(0);
  await expect(page.getByText('Server <b>1</b>', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Revoke' }).click();
  await page.getByRole('button', { name: 'Revoke key' }).click();
  await expect(page.getByText('No API keys yet.')).toBeVisible();

  const hooks = page.getByRole('region', { name: 'Webhooks' });
  await hooks.getByLabel('Endpoint URL').fill('https://10.internal/x');
  await hooks.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(hooks.getByText('Use a public https address.')).toBeVisible();
  await hooks.getByLabel('Endpoint URL').fill('https://fail.example.com/hook');
  await hooks.getByRole('button', { name: 'Add endpoint' }).click();
  await expect(hooks.getByTestId('secret')).toContainText('whsec_');
  await hooks.getByLabel('I saved it').check();
  await hooks.getByRole('button', { name: 'Continue' }).click();
  await hooks.getByRole('button', { name: 'Send test' }).click();
  await expect(hooks.getByText('webhook.test')).toBeVisible();
  await expect(hooks.getByText('HTTP 500')).toBeVisible();
  await hooks.getByRole('button', { name: 'Retry' }).click();
  await expect(hooks.getByText('Queued')).toBeVisible();
  await hooks.getByRole('button', { name: 'Rotate secret' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rotate secret' }).click();
  await expect(hooks.getByText('Your new signing secret')).toBeVisible();
  await expect(hooks.getByRole('button', { name: 'Rotate secret' })).toBeDisabled();
  await hooks.getByLabel('I saved it').check();
  await hooks.getByRole('button', { name: 'Continue' }).click();
  await hooks.getByRole('button', { name: 'Rotate secret' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Rotate secret' }).click();
  await expect(page.getByRole('dialog').getByText('still in progress')).toBeVisible();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await hooks.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete endpoint' }).click();
  await expect(hooks.getByText('No endpoints yet.')).toBeVisible();
});

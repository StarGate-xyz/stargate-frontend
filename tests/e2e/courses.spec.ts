import { Keypair, Networks, TransactionBuilder, type Transaction } from '@stellar/stellar-sdk';
import { createJob, expect, expectAccessible, expectNoSidewaysScroll, onLedger, PASSWORD, signUp, stubFreighter, stubHorizon, test } from './helpers';

const DAY = 86_400_000;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();
const locked = () => ({ status: 'locked', client: 'GCLIENT', locked_at: at(0), deliver_by: at(14 * DAY) });
const delivered = () => ({ ...locked(), status: 'delivered', delivered_at: at(0), review_ends: at(7 * DAY) });
const light = (tone: string) => `[data-light=${tone}]`;
const viaFreighter = { name: 'Continue with Freighter' };

test.beforeEach(async ({ page }) => { await signUp(page, { name: 'Ada' }); });

test('from "Don’t teach yet" to green to paid', async ({ page, context }) => {
  // The freelancer creates the job.
  await page.goto('/dashboard/courses');
  await page.getByRole('link', { name: 'New course' }).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByLabel('What will you teach?')).toBeFocused();
  await page.getByLabel('What will you teach?').fill('IGCSE maths, 8 lessons');
  await page.getByLabel('Price in dollars').fill('800');
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Don’t teach yet');
  await expect(page.locator(light('off'))).toBeVisible();
  const id = page.url().split('/').pop()!;

  // The client opens the link and locks the money.
  const client = await context.newPage();
  const { state } = await stubFreighter(client);
  const horizon = await stubHorizon(client);
  await client.goto(`/course/${id}`);
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('Lock $800.00 so Ada can start teaching');
  await client.getByRole('button', { name: 'Lock $800.00' }).click();
  await client.getByRole('button', viaFreighter).click();
  await expect(client.getByText('Sent. Waiting for the network…')).toBeVisible();
  // The network taking it is not enough to turn the light green.
  await expect(client.locator(light('on'))).toHaveCount(0);
  expect([state.signatures, horizon.posts.length]).toEqual([1, 1]);
  await onLedger(page.request, id, locked());
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('$800.00 is locked. Ada can start teaching.');

  // The freelancer's page turns green by itself.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('$800.00 is locked for you. Start teaching.', { timeout: 12_000 });
  await expect(page.locator(light('on'))).toBeVisible();

  await onLedger(page.request, id, delivered());
  await client.reload();
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('Ada says the lessons are finished');
  await client.getByRole('button', { name: 'Approve and pay $800.00' }).click();
  await client.getByRole('button', viaFreighter).click();
  await expect(client.getByText('Sent. Waiting for the network…')).toBeVisible();
  await onLedger(page.request, id, { status: 'settled', outcome: 'approved', to_freelancer: '800.0000000' });
  await expect(client.getByText('The student approved the lessons. $800.00 went to Ada.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You were paid $800.00');
});

test('never says start when a blocked wallet locked the money', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { problem: 'client_blocked' });
  await page.goto(`/dashboard/courses/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Don’t teach');
  await expect(page.locator(light('on'))).toHaveCount(0);
  await page.goto('/dashboard/courses');
  await expect(page.getByText('Don’t teach', { exact: true })).toBeVisible();
});

test('money from a blocked wallet has a way back', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { problem: 'client_blocked', client: 'GCLIENT', deliver_by: at(DAY) });
  await page.goto(`/dashboard/courses/${id}`);
  await expect(page.getByRole('button', { name: 'Give the money back' })).toBeVisible();
  await page.goto(`/course/${id}`);
  await expect(page.getByText(/Ada can return it now, or you can take it back after/)).toBeVisible();
  await expect(page.locator('main').getByRole('button')).toHaveCount(0);
  await onLedger(page.request, id, { deliver_by: at(-1000) });
  await page.reload();
  await expect(page.getByRole('button', { name: 'Take $800.00 back' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Lock/ })).toHaveCount(0);
});

test('warns when the last ledger check is old or Stargate is unreachable', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { ...locked(), synced_at: at(-10 * 60_000) });
  await page.goto(`/dashboard/courses/${id}`);
  await expect(page.getByText('This may be out of date')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wait. We can’t check the money right now.');
  await expect(page.locator(light('on'))).toHaveCount(0);
  await page.goto('/dashboard/courses');
  await expect(page.getByText('Open to check')).toBeVisible();
  await page.goto(`/course/${id}`);
  await expect(page.getByText('This may be out of date')).toBeVisible();
  await expect(page.locator(light('on'))).toHaveCount(0);
  await page.goto(`/dashboard/courses/${id}`);
  await onLedger(page.request, id, { synced_at: null });
  await page.reload();
  await expect(page.locator(light('on'))).toBeVisible();
  await expect(page.getByText('This may be out of date')).toHaveCount(0);
  await page.route(`**/api/v1/job/${id}`, (route) => route.abort());
  await expect(page.getByText('This may be out of date')).toBeVisible({ timeout: 25_000 });
  await expect(page.locator(light('on'))).toHaveCount(0);
});

test('a wrong clock on this device changes nothing', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { ...locked(), deliver_by: at(-60_000) });
  await page.clock.install({ time: Date.now() - 20 * 60_000 });
  await page.goto(`/dashboard/courses/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The time to teach is over');
  await onLedger(page.request, id, locked());
  await page.clock.setSystemTime(Date.now() + 20 * 60_000);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('$800.00 is locked for you. Start teaching.');
  await expect(page.getByText('This may be out of date')).toHaveCount(0);
});

test('never says paid while the money is still in the contract', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { ...delivered(), status: 'settled', outcome: 'approved', to_freelancer: '800.0000000', freelancer_due: '800.0000000' });
  for (const path of [`/dashboard/courses/${id}`, `/course/${id}`]) {
    await page.goto(path);
    await expect(page.getByText('$800.00 belongs to Ada, whose wallet couldn’t receive it yet.')).toBeVisible();
    await expect(page.locator(light('on'))).toHaveCount(0);
    await expect(page.getByText(/went to Ada|You were paid/)).toHaveCount(0);
  }
});

test('the client sees the full address the money goes to', async ({ page }) => {
  const { id, freelancer } = await createJob(page);
  await page.goto(`/course/${id}`);
  await expect(page.getByRole('link', { name: freelancer })).toHaveAttribute('href', new RegExp(`/account/${freelancer}$`));
});

test('a sent step waits for its own result, and a refusal says what did not happen', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, locked());
  // The freelancer delivers while the client's wallet is open.
  await stubFreighter(page, { whileSigning: () => onLedger(page.request, id, delivered()) });
  const horizon = await stubHorizon(page);
  await page.goto(`/course/${id}`);
  const approve = async () => {
    await page.getByRole('button', { name: 'Approve and pay $800.00' }).click();
    // The job was not locked from this browser's practice wallet, so it isn't offered.
    await expect(page.getByRole('button', { name: /practice/ })).toHaveCount(0);
    await page.getByRole('button', viaFreighter).click();
  };
  await approve();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ada says the lessons are finished');
  await expect(page.getByText('Sent. Waiting for the network…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Something is wrong' })).toHaveCount(0);
  await onLedger(page.request, id, { status: 'settled', outcome: 'approved', to_freelancer: '800.0000000' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This course is finished');

  await onLedger(page.request, id, { ...locked(), outcome: null });
  horizon.submit = { codes: { transaction: 'tx_failed', operations: ['function_trapped'] } };
  await page.reload();
  await approve();
  await expect(page.getByRole('alert').getByText(/^Your approval was not recorded\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and pay $800.00' })).toBeEnabled();
});

test('explains what stopped a lock, and a refused or tampered transaction goes nowhere', async ({ page }) => {
  const { id } = await createJob(page);
  await stubFreighter(page, { tamper: true });
  const horizon = await stubHorizon(page);
  await page.goto(`/course/${id}`);
  const lock = async () => { await page.getByRole('button', { name: 'Lock $800.00' }).click(); await page.getByRole('button', viaFreighter).click(); };
  await onLedger(page.request, id, { prepare_error: [422, 'PAYER_INSUFFICIENT_USDC', 'This wallet does not have enough USDC.'] });
  await lock();
  await expect(page.getByRole('alert').getByText('This wallet does not have enough USDC. Nothing was sent.')).toBeVisible();
  await onLedger(page.request, id, { prepare_error: null });
  await lock();
  await expect(page.getByText('We stopped this step')).toBeVisible();
  // The server changes the price after the page was loaded: the page refuses to have it signed.
  await page.route(`**/api/v1/job/${id}`, (route) => route.abort());
  await onLedger(page.request, id, { amount_usdc: '900.0000000' });
  await lock();
  await expect(page.getByText('We stopped this step')).toBeVisible();
  expect(horizon.posts).toHaveLength(0);
});

test('each side sees only its own steps, and late steps appear on time', async ({ page }) => {
  const { id } = await createJob(page);
  const buttons = async (path: string) => { await page.goto(path); await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Course'); await page.waitForTimeout(300); return page.locator('main').getByRole('button').allTextContents(); };
  const [mine, theirs] = [`/dashboard/courses/${id}`, `/course/${id}`];
  await onLedger(page.request, id, locked());
  expect(await buttons(mine)).toEqual(['I’ve taught every lesson', 'Give the money back']);
  expect(await buttons(theirs)).toEqual(['Approve and pay $800.00']);
  await onLedger(page.request, id, { deliver_by: at(-1000) });
  expect(await buttons(mine)).toEqual(['Give the money back']);
  expect(await buttons(theirs)).toEqual(['Take $800.00 back', 'Approve and pay $800.00']);
  await onLedger(page.request, id, delivered());
  expect(await buttons(theirs)).toEqual(['Approve and pay $800.00', 'Something is wrong']);
  await onLedger(page.request, id, { review_ends: at(-1000) });
  expect(await buttons(theirs)).toEqual(['Pay out now', 'Approve and pay $800.00']);
  expect(await buttons(mine)).toEqual(['Pay out now', 'Give the money back']);
  await onLedger(page.request, id, { status: 'settled', outcome: 'silence', to_freelancer: '800.0000000', freelancer_due: '800.0000000' });
  expect(await buttons(mine)).toEqual(['Try paying it again']);
  await expect(page.getByText('$800.00 is waiting for you')).toBeVisible();
});

test('job pages are accessible and fit a phone', async ({ page }) => {
  const { id } = await createJob(page, { title: 'x'.repeat(120) });
  await onLedger(page.request, id, delivered());
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 360, height: 740 });
    for (const path of ['/dashboard/courses', '/dashboard/courses/new', `/dashboard/courses/${id}`, `/course/${id}`]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
      await expectNoSidewaysScroll(page);
    }
  }
  await page.goto('/course/nope');
  await expect(page.getByRole('heading', { name: 'Course not found' })).toBeVisible();
});

test('a practice wallet needs nothing installed, and is refused off testnet', async ({ page }) => {
  await signUp(page, { address: false, name: 'Ada' });
  const cors = { 'access-control-allow-origin': '*' };
  const funded = new Set<string>();
  const sent: string[] = [];
  let hiccups = 1;
  let broke = true;
  await page.route('https://friendbot.stellar.org/**', (route) => {
    if (hiccups-- > 0) return route.fulfill({ status: 503, headers: cors, body: '' });
    funded.add(new URL(route.request().url()).searchParams.get('addr')!);
    return route.fulfill({ headers: cors, json: {} });
  });
  await page.route('https://horizon-testnet.stellar.org/**', (route) => {
    const url = new URL(route.request().url());
    const id = url.pathname.split('/')[2] ?? '';
    if (url.pathname.startsWith('/accounts/')) {
      return funded.has(id)
        ? route.fulfill({ headers: cors, json: { id, account_id: id, sequence: '1', balances: [{ asset_type: 'native', balance: '10000.0000000' }], signers: [], thresholds: {}, flags: {}, data: {}, data_attr: {}, _links: {} } })
        : route.fulfill({ status: 404, headers: cors, json: { status: 404, title: 'Resource Missing' } });
    }
    const tx = new URLSearchParams(route.request().postData() ?? '').get('tx');
    if (broke && tx && TransactionBuilder.fromXDR(tx, Networks.TESTNET).operations.some((o) => o.type === 'pathPaymentStrictReceive')) {
      broke = false;
      return route.fulfill({ status: 400, headers: cors, json: { status: 400, title: 'Transaction Failed', extras: { result_codes: { transaction: 'tx_failed', operations: ['op_success', 'op_over_source_max'] } } } });
    }
    if (route.request().method() === 'POST') sent.push(new URLSearchParams(route.request().postData() ?? '').get('tx')!);
    return route.fulfill({ headers: cors, json: { hash: 'ab'.repeat(32), successful: true } });
  });
  await page.goto('/dashboard/courses/new');
  await page.getByLabel('Your password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Make a practice wallet' }).click();
  await page.getByLabel('What will you teach?').fill('Algebra');
  await page.getByLabel('Price in dollars').fill('5');
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Don’t teach yet');
  const id = page.url().split('/').pop()!;
  await page.goto(`/course/${id}`);
  const tryLock = async () => { await page.getByRole('button', { name: 'Lock $5.00' }).click(); await page.getByRole('button', { name: 'Try it with a practice wallet' }).click(); };
  await tryLock();
  await expect(page.getByText(/free test money doesn’t cover this price/)).toBeVisible();
  await tryLock();
  await expect(page.getByText('Sent. Waiting for the network…')).toBeVisible();

  const [first, second, lock] = sent.map((xdr) => TransactionBuilder.fromXDR(xdr, Networks.TESTNET) as Transaction);
  // The two sides are different wallets. Only the client's buys test USDC, and exactly the price.
  expect(first!.operations.map((o) => o.type)).toEqual(['changeTrust']);
  expect(second!.operations).toMatchObject([{ type: 'changeTrust' }, { type: 'pathPaymentStrictReceive', destAmount: '5.0000000' }]);
  expect(first!.source).not.toBe(second!.source);
  expect(lock!.source).toBe(second!.source);
  expect(Keypair.fromPublicKey(lock!.source).verify(lock!.hash(), lock!.signatures[0]!.signature)).toBe(true);

  await page.route(`**/api/v1/job/${id}`, async (route) => {
    const r = await route.fetch();
    const body = (await r.json()) as { network: object };
    return route.fulfill({ response: r, json: { ...body, network: { ...body.network, name: 'public', passphrase: Networks.PUBLIC } } });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Lock $5.00' }).click();
  await expect(page.getByRole('button', { name: 'Continue with Freighter' })).toBeVisible();
  await expect(page.getByRole('button', { name: /practice/ })).toHaveCount(0);
});

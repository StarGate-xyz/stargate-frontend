import { createJob, expect, expectAccessible, expectNoSidewaysScroll, onLedger, signUp, stubFreighter, stubHorizon, test } from './helpers';

const DAY = 86_400_000;
const at = (ms: number) => new Date(Date.now() + ms).toISOString();
const locked = () => ({ status: 'locked', client: 'GCLIENT', locked_at: at(0), deliver_by: at(14 * DAY) });
const delivered = () => ({ ...locked(), status: 'delivered', delivered_at: at(0), review_ends: at(7 * DAY) });
const light = (tone: string) => `[data-light=${tone}]`;
const viaFreighter = { name: 'Continue with Freighter' };

test.beforeEach(async ({ page }) => { await signUp(page, { name: 'Ada' }); });

test('from "Don’t start yet" to green to paid', async ({ page, context }) => {
  // The freelancer creates the job.
  await page.goto('/dashboard/jobs');
  await page.getByRole('link', { name: 'New job' }).click();
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByLabel('What will you deliver?')).toBeFocused();
  await page.getByLabel('What will you deliver?').fill('Logo and brand guide');
  await page.getByLabel('Price in dollars').fill('800');
  await page.getByRole('button', { name: 'Create link' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Don’t start yet');
  await expect(page.locator(light('off'))).toBeVisible();
  const id = page.url().split('/').pop()!;

  // The client opens the link and locks the money.
  const client = await context.newPage();
  const { state } = await stubFreighter(client);
  const horizon = await stubHorizon(client);
  await client.goto(`/job/${id}`);
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('Lock $800.00 so Ada can start');
  await client.getByRole('button', { name: 'Lock $800.00' }).click();
  await client.getByRole('button', viaFreighter).click();
  await expect(client.getByText('Sent. Waiting for the network…')).toBeVisible();
  // The network taking it is not enough to turn the light green.
  await expect(client.locator(light('on'))).toHaveCount(0);
  expect([state.signatures, horizon.posts.length]).toEqual([1, 1]);
  await onLedger(page.request, id, locked());
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('$800.00 is locked. Ada can start.');

  // The freelancer's page turns green by itself.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('$800.00 is locked for you. Start.', { timeout: 12_000 });
  await expect(page.locator(light('on'))).toBeVisible();

  await onLedger(page.request, id, delivered());
  await client.reload();
  await expect(client.getByRole('heading', { level: 1 })).toHaveText('Ada says it’s done');
  await client.getByRole('button', { name: 'Approve and pay $800.00' }).click();
  await client.getByRole('button', viaFreighter).click();
  await expect(client.getByText('Sent. Waiting for the network…')).toBeVisible();
  await onLedger(page.request, id, { status: 'settled', outcome: 'approved', to_freelancer: '800.0000000' });
  await expect(client.getByText('The client approved the work. $800.00 went to Ada.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You were paid $800.00');
});

test('never says start when a blocked wallet locked the money', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { problem: 'client_blocked' });
  await page.goto(`/dashboard/jobs/${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Don’t start');
  await expect(page.locator(light('on'))).toHaveCount(0);
  await page.goto('/dashboard/jobs');
  await expect(page.getByText('Don’t start', { exact: true })).toBeVisible();
  await page.goto(`/job/${id}`);
  await expect(page.getByRole('button', { name: /^Lock/ })).toHaveCount(0);
});

test('warns when the last ledger check is old or Stargate is unreachable', async ({ page }) => {
  const { id } = await createJob(page);
  await onLedger(page.request, id, { ...locked(), synced_at: at(-10 * 60_000) });
  await page.goto(`/dashboard/jobs/${id}`);
  await expect(page.getByText('This may be out of date')).toBeVisible();
  await onLedger(page.request, id, { synced_at: null });
  await page.reload();
  await expect(page.locator(light('on'))).toBeVisible();
  await expect(page.getByText('This may be out of date')).toHaveCount(0);
});

test('explains what stopped a lock, and a refused or tampered transaction goes nowhere', async ({ page }) => {
  const { id } = await createJob(page);
  await stubFreighter(page, { tamper: true });
  const horizon = await stubHorizon(page);
  await page.goto(`/job/${id}`);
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
  const buttons = async (path: string) => { await page.goto(path); await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Job'); await page.waitForTimeout(300); return page.locator('main').getByRole('button').allTextContents(); };
  const [mine, theirs] = [`/dashboard/jobs/${id}`, `/job/${id}`];
  await onLedger(page.request, id, locked());
  expect(await buttons(mine)).toEqual(['I’ve delivered', 'Give the money back']);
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
    for (const path of ['/dashboard/jobs', '/dashboard/jobs/new', `/dashboard/jobs/${id}`, `/job/${id}`]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
      await expectNoSidewaysScroll(page);
    }
  }
  await page.goto('/job/nope');
  await expect(page.getByRole('heading', { name: 'Job not found' })).toBeVisible();
});

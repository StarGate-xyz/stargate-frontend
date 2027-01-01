import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type APIRequestContext, type Page } from '@playwright/test';
import { Keypair, Networks, TransactionBuilder } from '@stellar/stellar-sdk';

export const ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const PASSWORD = 'correct horse battery';
const HORIZON = 'https://horizon-testnet.stellar.org/transactions';

/** Every test fails on a script error or a Content-Security-Policy violation. */
export const test = base.extend<{ clean: void }>({
  clean: [async ({ page }, use) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (/Content.Security.Policy|hydrat/i.test(m.text())) problems.push(m.text()); });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

const unique = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Signs up through the API and leaves the browser logged in. */
export async function signUp(page: Page, { address = true, name = 'Corner Coffee' } = {}) {
  const email = `m${unique()}@example.com`;
  const r = await page.request.post('/api/v1/auth/register', { data: { name, email, password: PASSWORD } });
  expect(r.status()).toBe(201);
  const { recovery_code } = (await r.json()) as { recovery_code: string };
  if (address) {
    const set = await page.request.put('/api/v1/merchants/me/address', { data: { stellar_address: Keypair.random().publicKey(), password: PASSWORD } });
    expect(set.status()).toBe(200);
  }
  return { email, recovery_code };
}

export type Created = { id: string; payment_url: string; muxed_address: string };
export async function createInvoice(page: Page, data: Record<string, unknown> = {}): Promise<Created> {
  const r = await page.request.post('/api/v1/invoices', { data: { amount_usdc: '12.50', description: 'Two bags of coffee', reference: 'order-1042', ...data } });
  expect(r.status()).toBe(201);
  return ((await r.json()) as { invoice: Created }).invoice;
}

/** Plays the reconciler: changes an invoice behind the app's back. */
export const ledger = async (request: APIRequestContext, id: string, change: Record<string, unknown>) =>
  expect((await request.post(`${process.env.MOCK_URL ?? 'http://localhost:3101'}/__test/invoices/${id}`, { data: change })).status()).toBe(200);

type FreighterOptions = { installed?: boolean; passphrase?: string; reject?: 'once' | 'always'; tamper?: boolean; whileSigning?: () => Promise<unknown> };

/** Answers Freighter's real message protocol, so the real client library runs. Signs with a real key. */
export async function stubFreighter(page: Page, { installed = true, passphrase = Networks.TESTNET, reject, tamper, whileSigning }: FreighterOptions = {}) {
  const payer = Keypair.random();
  const state = { signatures: 0, passphrase };
  let rejections = reject === 'always' ? Infinity : reject === 'once' ? 1 : 0;
  await page.exposeFunction('__freighter', async (message: { type: string; transactionXdr?: string }) => {
    switch (message.type) {
      case 'REQUEST_CONNECTION_STATUS': return { isConnected: true };
      case 'REQUEST_ACCESS': return { publicKey: payer.publicKey() };
      case 'REQUEST_NETWORK_DETAILS': return { networkDetails: { network: 'X', networkName: 'X', networkUrl: '', networkPassphrase: state.passphrase } };
      case 'SUBMIT_TRANSACTION': {
        if (rejections-- > 0) return { apiError: { code: -4, message: 'The user rejected this request.' } };
        await whileSigning?.();
        const tx = TransactionBuilder.fromXDR(tamper ? tampered(payer) : message.transactionXdr!, Networks.TESTNET);
        tx.sign(payer);
        state.signatures++;
        return { signedTransaction: tx.toXDR(), signerAddress: payer.publicKey() };
      }
      default: return {};
    }
  });
  if (installed) {
    await page.addInitScript(() => {
      window.addEventListener('message', async ({ data }) => {
        if (data?.source !== 'FREIGHTER_EXTERNAL_MSG_REQUEST') return;
        const answer = await (window as unknown as { __freighter: (m: unknown) => Promise<object> }).__freighter(data);
        // "messagedId" is how the extension really spells it.
        window.postMessage({ source: 'FREIGHTER_EXTERNAL_MSG_RESPONSE', messagedId: data.messageId, ...answer }, window.location.origin);
      });
    });
  }
  return { payer, state };
}

function tampered(payer: Keypair) {
  // Any other valid transaction will do.
  return new TransactionBuilder({ accountId: () => payer.publicKey(), sequenceNumber: () => '7', incrementSequenceNumber: () => {} } as never, { fee: '100', networkPassphrase: Networks.TESTNET }).setTimeout(60).build().toXDR();
}

type HorizonOptions = { submit?: 'ok' | 'drop' | 'timeout' | { codes: { transaction: string; operations?: string[] } }; found?: boolean };

/** Stands in for Horizon. `found` can be flipped later to let the transaction appear on the ledger. */
export async function stubHorizon(page: Page, options: HorizonOptions = {}) {
  const horizon = { found: options.found ?? false, submit: options.submit ?? 'ok', closed: Date.now(), posts: [] as string[], hash: '' };
  const cors = { 'Access-Control-Allow-Origin': '*' };
  await page.route(`${new URL(HORIZON).origin}/ledgers**`, (route) => route.fulfill({
    status: 200, headers: { 'access-control-allow-origin': '*' }, json: { _embedded: { records: [{ closed_at: new Date(horizon.closed).toISOString() }] } },
  }));
  await page.route(`${HORIZON}**`, async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      return route.fulfill({ status: horizon.found ? 200 : 404, headers: cors, json: horizon.found ? { successful: true } : { status: 404 } });
    }
    const xdr = new URLSearchParams(request.postData() ?? '').get('tx') ?? '';
    horizon.posts.push(xdr);
    horizon.hash = Buffer.from(TransactionBuilder.fromXDR(xdr, Networks.TESTNET).hash()).toString('hex');
    if (horizon.submit === 'drop') return route.abort('connectionreset');
    if (horizon.submit === 'timeout') return route.fulfill({ status: 504, headers: cors, json: { status: 504 } });
    if (horizon.submit === 'ok') return route.fulfill({ status: 200, headers: cors, json: { hash: horizon.hash, successful: true } });
    return route.fulfill({ status: 400, headers: cors, json: { status: 400, extras: { result_codes: horizon.submit.codes } } });
  });
  return horizon;
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

export async function expectNoSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0);
}

export type CreatedJob = { id: string; job_url: string; freelancer: string };
export async function createJob(page: Page, data: Record<string, unknown> = {}): Promise<CreatedJob> {
  const r = await page.request.post('/api/v1/jobs', { data: { title: 'IGCSE maths, 8 lessons', amount_usdc: '800', deliver_in_days: 14, ...data } });
  expect(r.status()).toBe(201);
  return ((await r.json()) as { job: CreatedJob }).job;
}
/** Plays the contract: changes a job behind the app's back. */
export const onLedger = async (request: APIRequestContext, id: string, change: Record<string, unknown>) =>
  expect((await request.post(`${process.env.MOCK_URL ?? 'http://localhost:3101'}/__test/jobs/${id}`, { data: change })).status()).toBe(200);

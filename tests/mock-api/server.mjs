// An in-memory stand-in for the Stargate API (docs/API.md in stargate-backend).
// For development and tests only. It never ships with the app. State is lost on exit.
// Routes under /__test let the tests play the part of the ledger and reconciler.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { Account, Address, Asset, Contract, Keypair, MuxedAccount, Networks, Operation, StrKey, TransactionBuilder, nativeToScVal, xdr } from '@stellar/stellar-sdk';

const MOCK_URL = new URL(process.env.MOCK_URL ?? 'http://localhost:3101');
const APP_URL = process.env.APP_URL ?? 'http://localhost:3100';
const ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
const NETWORK = { name: 'testnet', passphrase: Networks.TESTNET, horizon_url: 'https://horizon-testnet.stellar.org', usdc_issuer: ISSUER };
const AMOUNT = /^\d{1,12}(\.\d{1,7})?$/;

const merchants = new Map();
const sessions = new Map();
const invoices = new Map();
const jobs = new Map();
const streams = new Map();
let nextMuxedId = 1n;

class Fail extends Error {
  constructor(status, code, message = code) { super(message); this.status = status; this.code = code; }
}
const invalid = (message) => new Fail(400, 'VALIDATION_FAILED', message);
const secret = (prefix) => prefix + randomBytes(24).toString('base64url');
const now = () => new Date().toISOString();
const seven = (v) => { const [w, f = ''] = v.split('.'); return `${BigInt(w)}.${f.padEnd(7, '0')}`; };
const stroops = (v) => BigInt(seven(v).replace('.', ''));

const view = (m) => ({ id: m.id, name: m.name, email: m.email, stellar_address: m.stellar_address, created_at: m.created_at });
const invoiceView = ({ merchant_id: _m, payments: _p, prepare_error: _e, ...i }) => i;

function announce(invoice) {
  for (const res of streams.get(invoice.id) ?? []) {
    res.write(`event: status\ndata: ${JSON.stringify({ status: invoice.status })}\n\n`);
    if (invoice.status !== 'pending') res.end();
  }
}

function current(req) {
  const token = /(?:^|;\s*)sg_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
  const m = merchants.get(sessions.get(token));
  if (!m) throw new Fail(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  return m;
}
function currentOrKey(req) {
  const key = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
  if (!key) return current(req);
  const m = [...merchants.values()].find((x) => x.keys.some((k) => k.secret === key));
  if (!m) throw new Fail(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  return m;
}
const signIn = (res, m) => {
  const token = secret('');
  sessions.set(token, m.id);
  res.setHeader('Set-Cookie', [`sg_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`]);
};
const byEmail = (email) => [...merchants.values()].find((m) => m.email === String(email).toLowerCase());
const own = (list, id, what) => {
  const found = list.find((x) => x.id === id);
  if (!found) throw new Fail(404, `${what}_NOT_FOUND`, 'That does not exist.');
  return found;
};
const password = (v) => { if (typeof v !== 'string' || v.length < 10 || v.length > 200) throw invalid('password: must be at least 10 characters'); return v; };
const LOCK = 'CCO2IEA63JKH5RN6FUWK7VOEHJSEEEAVASA7DU2D66X2DYMMIAA3CG32';
const REFEREE = 'GBVO6AGTW3NOV5HMRS24YG6H2D5PZRPDSQYFVISZOOUIDSIFD3QBOJBF';
const jobView = ({ merchant_id, prepare_error: _e, ...j }) => {
  const synced_at = j.synced_at ?? now();
  const safe_to_start = j.status === 'locked' && !j.problem && Date.parse(j.deliver_by) > Date.now() && Date.now() - Date.parse(synced_at) < 120_000;
  return { ...j, freelancer_name: merchants.get(merchant_id).name, synced_at, safe_to_start };
};
const jobTerms = (j) => {
  const fields = {
    amount: nativeToScVal(stroops(j.amount_usdc), { type: 'i128' }), delivery_secs: nativeToScVal(BigInt(j.deliver_days * 86_400), { type: 'u64' }),
    freelancer: new Address(j.freelancer).toScVal(), id: xdr.ScVal.scvBytes(Buffer.from(j.id.replaceAll('-', ''), 'hex')),
    referee: new Address(j.referee).toScVal(), review_secs: nativeToScVal(BigInt(j.review_secs), { type: 'u64' }),
  };
  return xdr.ScVal.scvMap(Object.entries(fields).map(([k, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val })));
};
const delivery = (event_type) => ({
  id: randomUUID(), event_type, invoice_id: null, status: 'pending', attempts: 0, response_code: null, last_error: null,
  next_attempt_at: now(), delivered_at: null, created_at: now(),
});

const routes = [
  ['POST', '/auth/register', ({ body, res }) => {
    if (!body.name?.trim()) throw invalid('name: required');
    if (!/^\S+@\S+\.\S+$/.test(body.email ?? '')) throw invalid('email: Invalid email address');
    password(body.password);
    if (byEmail(body.email)) throw new Fail(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    const m = {
      id: randomUUID(), name: body.name.trim(), email: body.email.toLowerCase(), password: body.password, stellar_address: null, created_at: now(),
      recovery: secret('rc_'), keys: [], webhooks: [], attention: 0, idempotency: new Map(),
    };
    merchants.set(m.id, m);
    signIn(res, m);
    return [201, { merchant: view(m), recovery_code: m.recovery }];
  }],
  ['POST', '/auth/login', ({ body, res }) => {
    const m = byEmail(body.email);
    if (!m || m.password !== body.password) throw new Fail(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    signIn(res, m);
    return [200, { merchant: view(m) }];
  }],
  ['POST', '/auth/reset', ({ body, res }) => {
    const m = byEmail(body.email);
    password(body.new_password);
    if (!m || m.recovery !== body.recovery_code) throw new Fail(401, 'INVALID_RECOVERY_CODE', 'Email or recovery code is incorrect.');
    for (const [token, id] of sessions) if (id === m.id) sessions.delete(token);
    Object.assign(m, { password: body.new_password, recovery: secret('rc_') });
    signIn(res, m);
    return [200, { merchant: view(m), recovery_code: m.recovery }];
  }],
  ['POST', '/auth/logout', ({ req, res }) => {
    sessions.delete(/sg_session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]);
    res.setHeader('Set-Cookie', ['sg_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0']);
    return [204];
  }],
  ['GET', '/merchants/me', ({ req }) => [200, { merchant: view(current(req)) }]],
  ['PATCH', '/merchants/me', ({ req, body }) => {
    const m = current(req);
    if (body.name !== undefined) m.name = body.name.trim() || (() => { throw invalid('name: required'); })();
    return [200, { merchant: view(m) }];
  }],
  ['POST', '/merchants/me/recovery-code', ({ req, body }) => {
    const m = current(req);
    if (m.password !== body.password) throw new Fail(401, 'INVALID_CREDENTIALS', 'That password is incorrect.');
    m.recovery = secret('rc_');
    return [200, { recovery_code: m.recovery }];
  }],
  ['PUT', '/merchants/me/address', ({ req, body }) => {
    const m = current(req);
    if (m.password !== body.password) throw new Fail(401, 'INVALID_CREDENTIALS', 'That password is incorrect.');
    if (!StrKey.isValidEd25519PublicKey(body.stellar_address)) throw new Fail(422, 'INVALID_ADDRESS', 'Enter a Stellar account address that starts with G.');
    // The issuer itself stands in for "an account without a trustline".
    if (body.stellar_address === ISSUER) throw new Fail(422, 'NO_USDC_TRUSTLINE', 'That account cannot receive USDC yet. Add a USDC trustline in your wallet first.');
    m.stellar_address = body.stellar_address;
    return [200, { merchant: view(m) }];
  }],
  ['GET', '/merchants/me/stats', ({ req }) => {
    const m = current(req);
    const mine = [...invoices.values()].filter((i) => i.merchant_id === m.id);
    const paid = mine.filter((i) => i.status === 'paid');
    const total = paid.reduce((sum, i) => sum + stroops(i.amount_usdc), 0n).toString().padStart(8, '0');
    return [200, {
      paid_usdc: `${total.slice(0, -7)}.${total.slice(-7)}`, paid_count: paid.length, pending_count: mine.filter((i) => i.status === 'pending').length,
      attention_count: mine.flatMap((i) => i.payments).filter((p) => p.outcome !== 'matched').length,
      has_api_key: m.keys.length > 0, has_webhook: m.webhooks.length > 0,
    }];
  }],
  ['POST', '/invoices', ({ req, body }) => {
    const m = currentOrKey(req);
    const { amount_usdc, description, reference, expires_in_minutes = 60 } = body;
    if (typeof amount_usdc !== 'string' || !AMOUNT.test(amount_usdc) || stroops(amount_usdc) === 0n) throw invalid('amount_usdc: must be a decimal string with up to 7 places, like "12.50"');
    if (!Number.isInteger(expires_in_minutes) || expires_in_minutes < 5 || expires_in_minutes > 43_200) throw invalid('expires_in_minutes: out of range');
    if (!m.stellar_address) throw new Fail(409, 'PAYOUT_ADDRESS_REQUIRED', 'Add a payout address before creating invoices.');
    const key = req.headers['idempotency-key'];
    const details = JSON.stringify(body);
    const earlier = key && m.idempotency.get(key);
    if (earlier) {
      if (earlier.details !== details) throw new Fail(409, 'IDEMPOTENCY_CONFLICT', 'This Idempotency-Key was already used for a different request.');
      return [201, { invoice: invoiceView(invoices.get(earlier.id)) }];
    }
    const id = randomUUID();
    const invoice = {
      id, amount_usdc: seven(amount_usdc), description: description ?? null, reference: reference ?? null, status: 'pending', cancelling: false,
      muxed_address: new MuxedAccount(new Account(m.stellar_address, '0'), (nextMuxedId++).toString()).accountId(), destination: m.stellar_address,
      payment_url: `${APP_URL}/pay/${id}`, expires_at: new Date(Date.now() + expires_in_minutes * 60_000).toISOString(), paid_at: null, payer: null,
      payment_tx_hash: null, created_at: now(), merchant_id: m.id, payments: [],
    };
    invoices.set(id, invoice);
    if (key) m.idempotency.set(key, { details, id });
    return [201, { invoice: invoiceView(invoice) }];
  }],
  ['GET', '/invoices', ({ req, query }) => {
    const m = currentOrKey(req);
    const q = query.get('q')?.toLowerCase();
    const status = query.get('status');
    const attention = query.get('attention') === 'true';
    const limit = Number(query.get('limit') ?? 25);
    const all = [...invoices.values()].reverse().filter((i) => i.merchant_id === m.id && (!attention || i.payments.some((p) => p.outcome !== 'matched')) && (!status || i.status === status) &&
      (!q || i.id.startsWith(q) || i.reference?.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q)));
    const from = query.get('cursor') ? all.findIndex((i) => i.id === query.get('cursor')) + 1 : 0;
    const page = all.slice(from, from + limit);
    return [200, { invoices: page.map(invoiceView), next_cursor: from + limit < all.length ? page.at(-1).id : null }];
  }],
  ['GET', '/invoices/:id', ({ req, id }) => {
    const m = currentOrKey(req);
    const i = own([...invoices.values()].filter((x) => x.merchant_id === m.id), id, 'INVOICE');
    return [200, { invoice: invoiceView(i), payments: i.payments }];
  }],
  ['POST', '/invoices/:id/cancel', ({ req, id }) => {
    const m = currentOrKey(req);
    const i = own([...invoices.values()].filter((x) => x.merchant_id === m.id), id, 'INVOICE');
    if (i.status !== 'pending') throw new Fail(409, 'INVOICE_NOT_PENDING', 'Only a pending invoice can be cancelled.');
    i.cancelling = true;
    return [200, { invoice: invoiceView(i) }];
  }],
  ['GET', '/checkout/:id', ({ id }) => {
    const i = own([...invoices.values()], id, 'INVOICE');
    return [200, {
      invoice: {
        id, merchant_name: merchants.get(i.merchant_id).name, amount_usdc: i.amount_usdc, description: i.description, status: i.status, cancelling: i.cancelling,
        muxed_address: i.muxed_address, expires_at: i.expires_at, paid_at: i.paid_at, payment_tx_hash: i.payment_tx_hash,
      },
      network: NETWORK,
    }];
  }],
  ['POST', '/checkout/:id/prepare', ({ id, body }) => {
    const i = own([...invoices.values()], id, 'INVOICE');
    if (i.prepare_error) throw new Fail(...i.prepare_error);
    if (!StrKey.isValidEd25519PublicKey(body.payer)) throw new Fail(422, 'INVALID_ADDRESS', 'That is not a Stellar account address.');
    if (i.status !== 'pending' || i.cancelling || Date.parse(i.expires_at) < Date.now() + 15_000) throw new Fail(409, 'INVOICE_NOT_PAYABLE', 'This invoice can no longer be paid.');
    const maxTime = Math.min(Math.floor(Date.parse(i.expires_at) / 1000), Math.floor(Date.now() / 1000) + 300);
    const xdr = new TransactionBuilder(new Account(body.payer, '100'), { fee: '10000', networkPassphrase: NETWORK.passphrase, timebounds: { minTime: 0, maxTime } })
      .addOperation(Operation.payment({ destination: i.muxed_address, asset: new Asset('USDC', ISSUER), amount: i.amount_usdc }))
      .build().toXDR();
    return [200, { xdr, network_passphrase: NETWORK.passphrase }];
  }],
  ['GET', '/checkout/:id/events', ({ id, req, res }) => {
    const i = own([...invoices.values()], id, 'INVOICE');
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.write(`event: status\ndata: ${JSON.stringify({ status: i.status })}\n\n`);
    if (i.status !== 'pending') return res.end();
    const open = streams.get(id) ?? new Set();
    streams.set(id, open.add(res));
    const beat = setInterval(() => res.write(': keep-alive\n\n'), 15_000);
    req.on('close', () => { clearInterval(beat); open.delete(res); });
  }],
  ['POST', '/jobs', ({ req, body }) => {
    const m = currentOrKey(req);
    if (!body.title?.trim()) throw invalid('title: required');
    if (typeof body.amount_usdc !== 'string' || !AMOUNT.test(body.amount_usdc) || stroops(body.amount_usdc) === 0n) throw invalid('amount_usdc: must be more than zero');
    if (!m.stellar_address) throw new Fail(409, 'PAYOUT_ADDRESS_REQUIRED', 'Add a payout address before creating courses.');
    if (stroops(body.amount_usdc) > stroops('1000')) throw new Fail(422, 'AMOUNT_TOO_LARGE', 'One course can lock at most 1000 USDC for now.');
    const id = randomUUID();
    const job = {
      id, title: body.title.trim(), amount_usdc: seven(body.amount_usdc), freelancer: m.stellar_address, referee: REFEREE, contract_id: LOCK,
      deliver_days: body.deliver_in_days ?? 14, review_secs: 604_800, status: 'waiting', outcome: null, problem: null, client: null, locked_at: null, deliver_by: null,
      delivered_at: null, review_ends: null, disputed_at: null, referee_ends: null, to_freelancer: null, freelancer_due: '0.0000000', client_due: '0.0000000',
      created_at: now(), job_url: `${APP_URL}/course/${id}`, merchant_id: m.id,
    };
    jobs.set(id, job);
    return [201, { job: jobView(job) }];
  }],
  ['GET', '/jobs', ({ req, query }) => {
    const m = currentOrKey(req);
    const all = [...jobs.values()].reverse().filter((j) => j.merchant_id === m.id);
    const from = query.get('cursor') ? all.findIndex((j) => j.id === query.get('cursor')) + 1 : 0;
    const page = all.slice(from, from + 25);
    return [200, { jobs: page.map(jobView), next_cursor: from + 25 < all.length ? page.at(-1).id : null }];
  }],
  ['GET', '/job/:id', ({ id }) => [200, { job: jobView(own([...jobs.values()], id, 'JOB')), network: NETWORK }]],
  ['POST', '/job/:id/prepare', ({ id, body }) => {
    const j = own([...jobs.values()], id, 'JOB');
    if (j.prepare_error) throw new Fail(...j.prepare_error);
    const args = body.action === 'lock' ? [new Address(body.signer).toScVal(), jobTerms(j)] : [xdr.ScVal.scvBytes(createHash('sha256').update(jobTerms(j).toXDR()).digest())];
    const tx = new TransactionBuilder(new Account(body.signer, '100'), { fee: '90000', networkPassphrase: NETWORK.passphrase })
      .addOperation(new Contract(j.contract_id).call(body.action, ...args)).setTimeout(300).build();
    return [200, { xdr: tx.toXDR(), network_passphrase: NETWORK.passphrase }];
  }],
  ['GET', '/api-keys', ({ req }) => [200, { api_keys: current(req).keys.map(({ secret: _, ...k }) => k) }]],
  ['POST', '/api-keys', ({ req, body }) => {
    const m = current(req);
    if (!body.name?.trim()) throw invalid('name: required');
    const value = secret('sk_test_');
    const key = { id: randomUUID(), name: body.name.trim(), prefix: value.slice(0, 14), last_used_at: null, created_at: now() };
    m.keys.push({ ...key, secret: value });
    return [201, { api_key: key, secret: value }];
  }],
  ['DELETE', '/api-keys/:id', ({ req, id }) => {
    const m = current(req);
    own(m.keys, id, 'API_KEY');
    m.keys = m.keys.filter((k) => k.id !== id);
    return [204];
  }],
  ['GET', '/webhooks', ({ req }) => [200, { webhooks: current(req).webhooks.map(({ id, url, events, created_at }) => ({ id, url, events, created_at })) }]],
  ['POST', '/webhooks', ({ req, body }) => {
    const m = current(req);
    if (!Array.isArray(body.events) || !body.events.length) throw invalid('events: choose at least one');
    if (!/^https:\/\//.test(body.url ?? '') || /localhost|127\.|\.internal/.test(body.url)) throw new Fail(422, 'WEBHOOK_URL_REJECTED', 'Use a public https address.');
    const hook = { id: randomUUID(), url: body.url, events: body.events, created_at: now(), deliveries: [], rotated: false };
    m.webhooks.push(hook);
    return [201, { webhook: { id: hook.id, url: hook.url, events: hook.events, created_at: hook.created_at }, secret: secret('whsec_') }];
  }],
  ['DELETE', '/webhooks/:id', ({ req, id }) => {
    const m = current(req);
    own(m.webhooks, id, 'WEBHOOK');
    m.webhooks = m.webhooks.filter((w) => w.id !== id);
    return [204];
  }],
  ['POST', '/webhooks/:id/rotate-secret', ({ req, id }) => {
    const hook = own(current(req).webhooks, id, 'WEBHOOK');
    if (hook.rotated) throw new Fail(409, 'ROTATION_IN_PROGRESS', 'The last rotation is still in progress. Try again after 24 hours.');
    hook.rotated = true;
    return [200, { secret: secret('whsec_') }];
  }],
  ['POST', '/webhooks/:id/test', ({ req, id }) => {
    const hook = own(current(req).webhooks, id, 'WEBHOOK');
    const d = delivery('webhook.test');
    hook.deliveries.unshift(d);
    // URLs containing "fail" stand in for an endpoint that is down.
    if (hook.url.includes('fail')) Object.assign(d, { status: 'dead', attempts: 12, response_code: 500, last_error: 'HTTP 500', next_attempt_at: null });
    return [202, { delivery: d }];
  }],
  ['GET', '/webhooks/:id/deliveries', ({ req, id }) => [200, { deliveries: own(current(req).webhooks, id, 'WEBHOOK').deliveries.slice(0, 50) }]],
  ['POST', '/webhooks/deliveries/:id/retry', ({ req, id }) => {
    const d = own(current(req).webhooks.flatMap((w) => w.deliveries), id, 'DELIVERY');
    if (d.status !== 'dead') throw new Fail(409, 'DELIVERY_NOT_DEAD', 'Only a failed delivery can be retried.');
    Object.assign(d, { status: 'pending', next_attempt_at: now() });
    return [202, { delivery: d }];
  }],
];

/** What the ledger and the reconciler would do. */
const testRoutes = [
  ['POST', '/__test/invoices/:id', ({ id, body }) => {
    const i = own([...invoices.values()], id, 'INVOICE');
    const before = i.status;
    Object.assign(i, body);
    if (i.status === 'paid' && before !== 'paid') {
      Object.assign(i, { paid_at: now(), payment_tx_hash: body.payment_tx_hash ?? randomBytes(32).toString('hex'), payer: Keypair.random().publicKey(), cancelling: false });
      i.payments.push({ tx_hash: i.payment_tx_hash, payer: i.payer, amount_usdc: i.amount_usdc, outcome: 'matched', ledger_closed_at: i.paid_at });
    }
    if (i.status !== before) announce(i);
    return [200, { invoice: invoiceView(i) }];
  }],
  ['POST', '/__test/jobs/:id', ({ id, body }) => [200, { job: jobView(Object.assign(own([...jobs.values()], id, 'JOB'), body)) }]],
  // Echoes what reached the API, to prove what the web app's proxy passes on.
  ['GET', '/__test/headers', ({ req }) => [200, req.headers]],
];

const match = (list, method, path) => {
  for (const [m, pattern, handler] of list) {
    if (m !== method) continue;
    const found = new RegExp(`^${pattern.replace(':id', '([^/]+)')}$`).exec(path);
    if (found) return { handler, id: found[1] && decodeURIComponent(found[1]) };
  }
  return undefined;
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    let body = {};
    if (raw) try { body = JSON.parse(raw); } catch { throw new Fail(400, 'BAD_REQUEST', 'The request could not be processed.'); }
    const path = url.pathname.replace(/^\/api\/v1/, '');
    const found = match(url.pathname.startsWith('/api/v1/') ? [...routes, ...testRoutes.slice(-1)] : testRoutes, req.method, path);
    if (!found) throw new Fail(404, 'NOT_FOUND', 'Not found.');
    const result = found.handler({ req, res, body, id: found.id, query: url.searchParams });
    if (!Array.isArray(result)) return;
    const [status, json] = result;
    res.writeHead(status, json ? { 'Content-Type': 'application/json' } : {});
    res.end(json ? JSON.stringify(json) : undefined);
  } catch (err) {
    if (!(err instanceof Fail)) console.error(err);
    const { status = 500, code = 'INTERNAL', message } = err;
    if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code, message } }));
  }
}).listen(Number(MOCK_URL.port), MOCK_URL.hostname.replace(/[[\]]/g, ''), () => console.log(`Mock Stargate API on ${MOCK_URL.origin}`));

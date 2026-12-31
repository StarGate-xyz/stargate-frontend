import { WalletError } from './wallets';

/**
 * A throwaway testnet wallet kept in this browser, so anyone can try a whole job without
 * installing or buying anything. It refuses every network but testnet, where money has no value.
 */
export type PracticeRole = 'client' | 'freelancer';

const TESTNET = 'Test SDF Network ; September 2015';
const HORIZON = 'https://horizon-testnet.stellar.org';
const ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
/** The faucet gives 10,000 test XLM. Never spend more than this of it on one top-up. */
const MAX_XLM = '5000';
const TRIES = 4;
const storageKey = (role: PracticeRole) => `stargate:practice:${role}`;
const sdk = () => import('@stellar/stellar-sdk');

function onlyTestnet(passphrase: string) {
  if (passphrase !== TESTNET) throw new WalletError('failed', 'Practice wallets only exist on testnet.');
}

async function keypair(role: PracticeRole) {
  const { Keypair } = await sdk();
  try {
    const saved = localStorage.getItem(storageKey(role));
    if (saved) return Keypair.fromSecret(saved);
  } catch { /* damaged or blocked: make a new one */ }
  const made = Keypair.random();
  // Without storage the next step would sign with a different wallet, so stop here instead.
  try { localStorage.setItem(storageKey(role), made.secret()); } catch { throw new WalletError('failed', 'This browser does not let us keep a practice wallet.'); }
  return made;
}

/** The faucet and the test exchange drop requests now and then. Every step here checks first, so repeating is safe. */
async function patiently<T>(work: () => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await work(); } catch (err) {
      if (i === TRIES) throw new WalletError('failed', `The test network is not answering: ${(err as Error).message}`);
      await new Promise((done) => setTimeout(done, 1_500 * i));
    }
  }
}

/** Makes the wallet if needed, and makes sure it can receive USDC and holds at least `need` stroops of it. */
export async function openPractice(role: PracticeRole, passphrase: string, need = 0n): Promise<string> {
  onlyTestnet(passphrase);
  const { Asset, Horizon, NotFoundError, Operation, TransactionBuilder } = await sdk();
  const kp = await keypair(role);
  const address = kp.publicKey();
  const horizon = new Horizon.Server(HORIZON);
  const usdc = new Asset('USDC', ISSUER);
  return patiently(async () => {
    let account;
    try { account = await horizon.loadAccount(address); } catch (err) {
      if (!(err instanceof NotFoundError)) throw err;
      const res = await fetch(`https://friendbot.stellar.org/?addr=${address}`, { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`faucet ${res.status}`);
      account = await horizon.loadAccount(address);
    }
    const line = account.balances.find((b) => 'asset_code' in b && b.asset_code === 'USDC' && b.asset_issuer === ISSUER);
    const missing = need - BigInt(line?.balance.replace('.', '') ?? 0);
    if (line && missing <= 0n) return address;
    const tx = new TransactionBuilder(account, { fee: '100000', networkPassphrase: TESTNET });
    if (!line) tx.addOperation(Operation.changeTrust({ asset: usdc }));
    if (missing > 0n) {
      const digits = missing.toString().padStart(8, '0');
      tx.addOperation(Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax: MAX_XLM, destination: address, destAsset: usdc, destAmount: `${digits.slice(0, -7)}.${digits.slice(-7)}` }));
    }
    const ready = tx.setTimeout(60).build();
    ready.sign(kp);
    await horizon.submitTransaction(ready);
    return address;
  });
}

export async function signPractice(role: PracticeRole, xdr: string, passphrase: string): Promise<string> {
  onlyTestnet(passphrase);
  const { TransactionBuilder } = await sdk();
  const tx = TransactionBuilder.fromXDR(xdr, passphrase);
  tx.sign(await keypair(role));
  return tx.toXDR();
}

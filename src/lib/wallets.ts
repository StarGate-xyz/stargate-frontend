export type WalletId = 'freighter' | 'albedo';
export const WALLET_NAMES: Record<WalletId, string> = { freighter: 'Freighter', albedo: 'Albedo' };

export type WalletProblem = 'not_installed' | 'rejected' | 'wrong_network' | 'popup_blocked' | 'failed';
export class WalletError extends Error {
  constructor(readonly problem: WalletProblem, message: string = problem) { super(message); this.name = 'WalletError'; }
}

export type Signing = { xdr: string; payer: string; passphrase: string; network: 'testnet' | 'public' };

const freighter = () => import('@stellar/freighter-api');
const albedo = async () => (await import('@albedo-link/intent')).default;

/** Popups must open right after a click, so the code that opens them has to be loaded by then. */
export function preloadWallets(): void {
  void freighter().catch(() => undefined);
  void albedo().catch(() => undefined);
}

function freighterFailure(error: { code?: number; message?: string }): WalletError {
  const rejected = error.code === -4 || /reject|declin|denied/i.test(error.message ?? '');
  return new WalletError(rejected ? 'rejected' : 'failed', error.message);
}

/**
 * Albedo's library never settles when its popup is blocked or closed by hand,
 * so the window it opens is watched here.
 */
async function withAlbedoPopup<T>(request: () => Promise<T>): Promise<T> {
  const open = window.open;
  let popup: Window | null | undefined;
  let result: Promise<T>;
  window.open = (...args) => (popup = open.apply(window, args));
  try { result = request(); } finally { window.open = open; }
  if (popup === null) throw new WalletError('popup_blocked');
  let timer: ReturnType<typeof setInterval> | undefined;
  const closed = new Promise<never>((_, reject) => {
    timer = setInterval(() => {
      if (!popup?.closed) return;
      clearInterval(timer);
      // The answer may have been posted just before the window closed.
      setTimeout(() => reject(new WalletError('rejected')), 500);
    }, 400);
  });
  try {
    return await Promise.race([result, closed]);
  } catch (err) {
    if (err instanceof WalletError) throw err;
    const { error, code, message } = (err ?? {}) as { error?: { code?: number; message?: string }; code?: number; message?: string };
    throw new WalletError((error?.code ?? code) === -4 ? 'rejected' : 'failed', error?.message ?? message);
  } finally {
    clearInterval(timer);
  }
}

/** Asks the wallet for the payer's address, checking its network first where the wallet has one. */
export async function connect(wallet: WalletId, passphrase: string): Promise<string> {
  if (wallet === 'albedo') {
    const api = await albedo();
    return (await withAlbedoPopup(() => api.publicKey({}))).pubkey;
  }
  const api = await freighter();
  if (!(await api.isConnected()).isConnected) throw new WalletError('not_installed');
  const access = await api.requestAccess();
  if (access.error) throw freighterFailure(access.error);
  if (!access.address) throw new WalletError('rejected');
  await requireFreighterNetwork(passphrase);
  return access.address;
}

async function requireFreighterNetwork(passphrase: string): Promise<void> {
  const details = await (await freighter()).getNetworkDetails();
  if (details.error) throw freighterFailure(details.error);
  if (details.networkPassphrase !== passphrase) throw new WalletError('wrong_network');
}

/** Returns the signed envelope. The wallet is never asked to submit it. */
export async function sign(wallet: WalletId, { xdr, payer, passphrase, network }: Signing): Promise<string> {
  if (wallet === 'albedo') {
    const api = await albedo();
    return (await withAlbedoPopup(() => api.tx({ xdr, pubkey: payer, network, submit: false }))).signed_envelope_xdr;
  }
  // The payer may have switched networks since connecting.
  await requireFreighterNetwork(passphrase);
  const signed = await (await freighter()).signTransaction(xdr, { networkPassphrase: passphrase, address: payer });
  if (signed.error) throw freighterFailure(signed.error);
  if (!signed.signedTxXdr) throw new WalletError('rejected');
  return signed.signedTxXdr;
}

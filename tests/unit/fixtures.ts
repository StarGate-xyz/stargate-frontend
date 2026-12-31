import { Account, Asset, Keypair, Memo, MuxedAccount, Networks, Operation, TransactionBuilder } from '@stellar/stellar-sdk';
import type { Checkout } from '@/lib/types';

export const ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const payer = Keypair.random();
export const merchant = Keypair.random().publicKey();
export const muxed = (id: string, base = merchant) => new MuxedAccount(new Account(base, '0'), id).accountId();

export const checkout: Checkout = {
  invoice: {
    id: '0b9e5c1e-6f0e-4f43-9d0a-3f1a2b7c8d90', merchant_name: 'Shop & Co', amount_usdc: '12.5000000', description: null, status: 'pending', cancelling: false,
    muxed_address: muxed('9007199254740993'), expires_at: '2030-01-01T00:00:00Z', paid_at: null, payment_tx_hash: null,
  },
  network: { name: 'testnet', passphrase: Networks.TESTNET, horizon_url: 'https://horizon-testnet.stellar.org', usdc_issuer: ISSUER },
};

type Change = { destination?: string; amount?: string; asset?: Asset; source?: string; memo?: Memo; twice?: boolean };
export function build({ destination = checkout.invoice.muxed_address, amount = '12.5', asset = new Asset('USDC', ISSUER), source = payer.publicKey(), memo, twice }: Change = {}) {
  const pay = Operation.payment({ destination, amount, asset });
  const b = new TransactionBuilder(new Account(source, '41'), { fee: '10000', networkPassphrase: Networks.TESTNET, timebounds: { minTime: 0, maxTime: 1_900_000_000 } }).addOperation(pay);
  if (twice) b.addOperation(pay);
  if (memo) b.addMemo(memo);
  return b.build();
}

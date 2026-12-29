import { Asset, Keypair, Memo, Networks } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { checkPrepared, readPayment, sameTransaction, transactionHash, UnexpectedTransaction } from '@/lib/xdr';
import { build, checkout, ISSUER, merchant, muxed, payer } from './fixtures';

const check = (xdr: string) => checkPrepared(xdr, payer.publicKey(), checkout);

it('reads the same values the Stellar SDK wrote', () => {
  expect(readPayment(build().toXDR())).toMatchObject({
    source: payer.publicKey(), destination: checkout.invoice.muxed_address, assetCode: 'USDC', assetIssuer: ISSUER, amount: 125_000_000n, maxTime: 1_900_000_000,
  });
});

it('computes the same hash as the SDK, signed or not', async () => {
  const tx = build();
  const payment = check(tx.toXDR());
  const expected = Buffer.from(tx.hash()).toString('hex');
  expect(await transactionHash(payment, Networks.TESTNET)).toBe(expected);
  tx.sign(payer);
  expect(sameTransaction(tx.toXDR(), payment)).toBe(true);
});

describe('refuses to sign', () => {
  it.each([
    ['another destination', build({ destination: muxed('9007199254740993', Keypair.random().publicKey()) })],
    ['another invoice of the same merchant', build({ destination: muxed('2') })],
    ['the merchant without the invoice id', build({ destination: merchant })],
    ['another amount', build({ amount: '12.5000001' })],
    ['a look-alike asset', build({ asset: new Asset('USDC', Keypair.random().publicKey()) })],
    ['XLM', build({ asset: Asset.native() })],
    ['a longer asset code', build({ asset: new Asset('USDCX', ISSUER) })],
    ['another payer', build({ source: Keypair.random().publicKey() })],
    ['a second operation', build({ twice: true })],
    ['a memo', build({ memo: Memo.text('hi') })],
  ])('%s', (_, tx) => expect(() => check(tx.toXDR())).toThrow(UnexpectedTransaction));
  it.each(['', 'AAAA', '%%%', build().toXDR().slice(0, 80)])('damaged data %#', (xdr) => expect(() => check(xdr)).toThrow(UnexpectedTransaction));
});

it('notices when a wallet returns a different transaction', () => {
  const payment = check(build().toXDR());
  const other = build({ amount: '99' });
  other.sign(payer);
  expect(sameTransaction(other.toXDR(), payment)).toBe(false);
  expect(sameTransaction('not base64!', payment)).toBe(false);
});

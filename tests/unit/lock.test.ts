import { Account, Address, Contract, Keypair, nativeToScVal, Networks, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk';
import { describe, expect, it } from 'vitest';
import { checkStep, lockKey } from '@/lib/lock';
import { sameTransaction, transactionHash, UnexpectedTransaction } from '@/lib/xdr';

const client = Keypair.random();
const other = Keypair.random().publicKey();
const job = {
  id: '11111111-1111-4111-8111-111111111111', freelancer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5', referee: 'GBVO6AGTW3NOV5HMRS24YG6H2D5PZRPDSQYFVISZOOUIDSIFD3QBOJBF',
  amount_usdc: '800.0000000', deliver_days: 14, review_secs: 604_800, contract_id: 'CCO2IEA63JKH5RN6FUWK7VOEHJSEEEAVASA7DU2D66X2DYMMIAA3CG32',
};
type Terms = typeof job;
// Built with the official SDK, so the hand-written code is checked against it.
const termsValue = (t: Terms) => xdr.ScVal.scvMap(Object.entries({
  amount: nativeToScVal(BigInt(t.amount_usdc.replace('.', '')), { type: 'i128' }), delivery_secs: nativeToScVal(BigInt(t.deliver_days * 86_400), { type: 'u64' }),
  freelancer: new Address(t.freelancer).toScVal(), id: xdr.ScVal.scvBytes(Buffer.from(t.id.replaceAll('-', ''), 'hex')),
  referee: new Address(t.referee).toScVal(), review_secs: nativeToScVal(BigInt(t.review_secs), { type: 'u64' }),
}).map(([k, val]) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val })));

type Change = { terms?: Partial<Terms>; method?: string; contract?: string; signer?: string; source?: string; fee?: string; twice?: boolean };
function lockTx({ terms, method = 'lock', contract = job.contract_id, signer = client.publicKey(), source = client.publicKey(), fee = '90000', twice }: Change = {}) {
  const call = new Contract(contract).call(method, new Address(signer).toScVal(), termsValue({ ...job, ...terms }));
  const b = new TransactionBuilder(new Account(source, '41'), { fee, networkPassphrase: Networks.TESTNET, timebounds: { minTime: 0, maxTime: 1_900_000_000 } }).addOperation(call);
  if (twice) b.addOperation(call);
  return b.build();
}
const check = (change?: Change) => checkStep(lockTx(change).toXDR(), 'lock', client.publicKey(), job);

describe('a job’s transaction', () => {
  it('has the key the contract on testnet gives these terms', async () =>
    expect(Buffer.from(await lockKey(job)).toString('hex')).toBe('6dab1413d7232872222acc5987e062ccb66460f5d1970df4a566802d5b2e02ff'));

  it('is accepted when it locks exactly this job, and its hash is right', async () => {
    const tx = lockTx();
    const step = await check();
    expect(step.maxTime).toBe(1_900_000_000);
    expect(await transactionHash(step, Networks.TESTNET)).toBe(Buffer.from(tx.hash()).toString('hex'));
    tx.sign(client);
    expect(sameTransaction(tx.toXDR(), step)).toBe(true);
    expect(sameTransaction(lockTx({ terms: { amount_usdc: '801.0000000' } }).toXDR(), step)).toBe(false);
  });

  it.each<[string, Change]>([
    ['another amount', { terms: { amount_usdc: '800.0000001' } }], ['another freelancer', { terms: { freelancer: other } }], ['another referee', { terms: { referee: other } }],
    ['less time to check', { terms: { review_secs: 1 } }], ['another deadline', { terms: { deliver_days: 1 } }], ['another job', { terms: { id: '21111111-1111-4111-8111-111111111111' } }],
    ['another contract', { contract: 'CDL7YB6VKSUX6IAIE2EXIBUIFZIVXEGWEBYZZ62IHPUHPNFAWFM4TOX2' }], ['another function', { method: 'take' }],
    ['someone else’s money', { signer: other }], ['another source', { source: other }], ['a huge fee', { fee: '10000001' }], ['two calls', { twice: true }],
  ])('is refused for %s', async (_, change) => { await expect(check(change)).rejects.toThrow(UnexpectedTransaction); });

  it('is refused when the API itself names a contract we don’t know, even if everything else agrees', async () => {
    const contract_id = 'CDL7YB6VKSUX6IAIE2EXIBUIFZIVXEGWEBYZZ62IHPUHPNFAWFM4TOX2';
    await expect(checkStep(lockTx({ contract: contract_id }).toXDR(), 'lock', client.publicKey(), { ...job, contract_id })).rejects.toThrow('a contract we don’t know');
  });

  it('is refused when it is a plain payment, already signed, or not a transaction', async () => {
    const pay = new TransactionBuilder(new Account(client.publicKey(), '41'), { fee: '100', networkPassphrase: Networks.TESTNET })
      .addOperation(Operation.createAccount({ destination: other, startingBalance: '5' })).setTimeout(60).build().toXDR();
    const signed = lockTx();
    signed.sign(client);
    for (const bad of [pay, signed.toXDR(), 'AAAA', 'not base64!']) {
      await expect(checkStep(bad, 'lock', client.publicKey(), job)).rejects.toThrow(UnexpectedTransaction);
    }
  });

  it('checks the other steps by their key', async () => {
    const step = (method: string, key: Uint8Array) => new TransactionBuilder(new Account(client.publicKey(), '41'), { fee: '100', networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(job.contract_id).call(method, xdr.ScVal.scvBytes(Buffer.from(key)))).setTimeout(60).build().toXDR();
    const key = await lockKey(job);
    await expect(checkStep(step('approve', key), 'approve', client.publicKey(), job)).resolves.toBeTruthy();
    await expect(checkStep(step('refund', key), 'approve', client.publicKey(), job)).rejects.toThrow('does not match');
    await expect(checkStep(step('approve', new Uint8Array(32)), 'approve', client.publicKey(), job)).rejects.toThrow('does not match');
  });
});

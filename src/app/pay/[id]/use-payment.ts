'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { ledgerTime, lookupTransaction, submitTransaction } from '@/lib/horizon';
import { problemBeforeSubmit, problemFromHorizon, type Problem } from '@/lib/problems';
import { canNoLongerLand, clearSubmission, loadSubmission, onSubmittedElsewhere, saveSubmission, type Submission } from '@/lib/submission';
import type { Checkout, Prepared } from '@/lib/types';
import { connect, sign, type WalletId } from '@/lib/wallets';
import { checkPrepared, sameTransaction, transactionHash, UnexpectedTransaction, type PreparedPayment } from '@/lib/xdr';

type Unsigned = { wallet: WalletId; payer: string; xdr: string; payment: PreparedPayment };

export type Step =
  | { kind: 'choose' }
  | { kind: 'connecting' | 'preparing' | 'signing'; wallet: WalletId }
  /** Albedo only: its second window has to open from a fresh click. */
  | ({ kind: 'ready' } & Unsigned)
  | { kind: 'sending' }
  /** `accepted`: the network took it. `sending`: we lost track and are asking the ledger. */
  | { kind: 'sent'; submission: Submission };

const LOOKUP_MS = 5_000;
/** Don't ask for a signature that is about to become useless. */
const MIN_SIGNING_SECONDS = 20;

/** Everything between "choose a wallet" and "the network has it". It never decides that an invoice is paid. */
export function usePayment(id: string) {
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [problem, setProblem] = useState<Problem>();
  const busy = useRef(false);

  // A refresh, or another tab, picks up what was already sent.
  useEffect(() => {
    const restore = setTimeout(() => {
      const submission = loadSubmission(id);
      if (submission) setStep((s) => (s.kind === 'choose' ? { kind: 'sent', submission } : s));
    }, 0);
    const unsubscribe = onSubmittedElsewhere(id, (submission) =>
      setStep((s) => (s.kind === 'choose' || s.kind === 'ready' ? { kind: 'sent', submission } : s)));
    return () => { clearTimeout(restore); unsubscribe(); };
  }, [id]);

  const stop = useCallback((reason?: Problem) => { setProblem(reason); setStep({ kind: 'choose' }); }, []);
  const accepted = useCallback((submission: Submission) => setStep({ kind: 'sent', submission }), []);

  const exclusively = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await action(); } finally { busy.current = false; }
  };

  const signAndSend = async ({ network }: Checkout, { wallet, payer, xdr, payment }: Unsigned) => {
    setStep({ kind: 'signing', wallet });
    let signed: string;
    let hash: string;
    try {
      signed = await sign(wallet, { xdr, payer, passphrase: network.passphrase, network: network.name });
      if (!sameTransaction(signed, payment)) throw new UnexpectedTransaction('The wallet returned a different transaction.');
      hash = await transactionHash(payment, network.passphrase);
      // Signing can take minutes. Someone else may have paid meanwhile, or the merchant may have cancelled.
      const { invoice } = await api<Checkout>(`/checkout/${encodeURIComponent(id)}`);
      if (invoice.status !== 'pending' || invoice.cancelling) throw new ApiError(409, 'INVOICE_NOT_PAYABLE', 'This invoice can no longer be paid.');
    } catch (err) {
      return stop(problemBeforeSubmit(err, wallet, network.name));
    }
    // Another tab may have paid while this one was signing.
    const other = loadSubmission(id);
    if (other) return accepted(other);
    // Recorded before it leaves, so neither a refresh nor a crash can lead to paying twice.
    const submission: Submission = { hash, maxTime: payment.maxTime, state: 'sending' };
    saveSubmission(id, submission);
    setStep({ kind: 'sending' });
    const result = await submitTransaction(network.horizon_url, signed, hash);
    if (result.kind === 'failed') {
      clearSubmission(id);
      return stop(problemFromHorizon(result.codes));
    }
    const sent: Submission = { ...submission, state: result.kind === 'accepted' ? 'accepted' : 'sending' };
    saveSubmission(id, sent);
    accepted(sent);
  };

  const start = (checkout: Checkout, wallet: WalletId) => exclusively(async () => {
    const { network, invoice } = checkout;
    setProblem(undefined);
    let unsigned: Unsigned;
    try {
      setStep({ kind: 'connecting', wallet });
      const payer = await connect(wallet, network.passphrase);
      setStep({ kind: 'preparing', wallet });
      const prepared = await api<Prepared>(`/checkout/${encodeURIComponent(invoice.id)}/prepare`, { method: 'POST', body: { payer } });
      if (prepared.network_passphrase !== network.passphrase) throw new UnexpectedTransaction('The network changed.');
      unsigned = { wallet, payer, xdr: prepared.xdr, payment: checkPrepared(prepared.xdr, payer, checkout) };
    } catch (err) {
      return stop(problemBeforeSubmit(err, wallet, network.name));
    }
    if (wallet === 'albedo') return setStep({ kind: 'ready', ...unsigned });
    await signAndSend(checkout, unsigned);
  });

  const confirm = (checkout: Checkout, clockOffset: number) => exclusively(async () => {
    if (step.kind !== 'ready') return;
    if ((Date.now() + clockOffset) / 1000 > step.payment.maxTime - MIN_SIGNING_SECONDS) {
      return stop({ title: 'That took a little too long', body: 'The request expired before it was signed. Nothing was sent. Try again.' });
    }
    await signAndSend(checkout, step);
  });

  return { step, problem, start, confirm, stop, accepted };
}

/**
 * After a lost connection, asks the ledger about the exact transaction that was
 * signed. Paying again is only offered once the ledger has moved past its time bound without it.
 */
export function useLedgerCheck(
  { id, horizonUrl, submission }: { id: string; horizonUrl: string; submission: Submission | undefined },
  { onAccepted, onLost }: { onAccepted: (s: Submission) => void; onLost: (refused: boolean) => void },
) {
  const latest = useRef({ onAccepted, onLost });
  useEffect(() => { latest.current = { onAccepted, onLost }; });

  const watching = submission?.state === 'sending' ? submission : undefined;
  useEffect(() => {
    if (!watching) return;
    let timer: ReturnType<typeof setTimeout>;
    let live = true;
    const look = async () => {
      // The ledger's time is read first: whatever closed by then is in the answer that follows.
      const closed = await ledgerTime(horizonUrl);
      const result = await lookupTransaction(horizonUrl, watching.hash);
      if (!live) return;
      if (result === 'applied') {
        const found: Submission = { ...watching, state: 'accepted' };
        saveSubmission(id, found);
        return latest.current.onAccepted(found);
      }
      if (result === 'failed' || (result === 'absent' && closed !== undefined && canNoLongerLand(watching.maxTime, closed))) {
        clearSubmission(id);
        return latest.current.onLost(result === 'failed');
      }
      timer = setTimeout(() => void look(), LOOKUP_MS);
    };
    void look();
    return () => { live = false; clearTimeout(timer); };
  }, [watching, horizonUrl, id]);
}

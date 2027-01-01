'use client';

import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { submitTransaction } from '@/lib/horizon';
import { checkStep, type PreparedStep } from '@/lib/lock';
import { finished } from '@/lib/job-state';
import { problemBeforeSubmit, problemFromStep, type Problem } from '@/lib/problems';
import type { Job, JobAction, JobView, Prepared } from '@/lib/types';
import { toStroops } from '@/lib/amount';
import { openPractice, signPractice, type PracticeRole } from '@/lib/practice';
import { connect, sign, WalletError, type WalletId } from '@/lib/wallets';
import { sameTransaction, transactionHash, UnexpectedTransaction } from '@/lib/xdr';

export type JobWallet = WalletId | 'practice';
type Unsigned = { action: JobAction; wallet: JobWallet; signer: string; xdr: string; prepared: PreparedStep };
export type Step =
  | { kind: 'idle' }
  | { kind: 'connecting' | 'preparing' | 'signing'; action: JobAction; wallet: JobWallet }
  /** Albedo only: its second window has to open from a fresh click. */
  | ({ kind: 'ready' } & Unsigned)
  /** Handed to the network. Over once the job itself shows it, or `failed`. */
  | { kind: 'sent'; action: JobAction; before: Job; xdr: string; failed?: Problem };

/** How long to wait for the job to change before offering another try. */
const GIVE_UP_MS = 60_000;
const USDC_CODES = ['PAYER_ACCOUNT_NOT_FOUND', 'PAYER_NO_USDC_TRUSTLINE', 'PAYER_INSUFFICIENT_USDC'];

function problemOf(err: unknown, wallet: JobWallet, network: 'testnet' | 'public'): Problem {
  if (wallet === 'practice' && err instanceof WalletError) return { title: 'The practice wallet didn’t work', body: `${err.message} Nothing was sent. Try again in a moment.` };
  if (err instanceof WalletError && wallet !== 'practice') return problemBeforeSubmit(err, wallet, network);
  if (err instanceof UnexpectedTransaction) return { title: 'We stopped this step', body: 'The transaction did not match this course, so it was not used. Nothing was sent. Tell the other side before you try again.' };
  if (err instanceof ApiError) {
    return { title: 'That didn’t work', body: `${err.message} Nothing was sent.`, link: USDC_CODES.includes(err.code) ? { label: 'How to get testnet USDC', href: '/docs#testnet-usdc' } : undefined };
  }
  return { title: 'That didn’t work', body: 'Nothing was sent. Try again in a moment.' };
}

/**
 * One signed step on a job. The contract accepts each step once, so trying again after a
 * lost connection can never pay twice.
 */
export function useStep(view: JobView | undefined, role: PracticeRole) {
  const [state, setState] = useState<Step>({ kind: 'idle' });
  const [stopped, setProblem] = useState<Problem>();
  const busy = useRef(false);

  // Finished as soon as the job says so, even if we were told it failed.
  const done = state.kind === 'sent' && view !== undefined && finished(state.action, view.job, state.before);
  const failed = state.kind === 'sent' && !done ? state.failed : undefined;
  const step: Step = done || failed ? { kind: 'idle' } : state;
  const problem = failed ?? stopped;
  const fail = (xdr: string, reason: Problem) => setState((s) => (s.kind === 'sent' && s.xdr === xdr ? { ...s, failed: reason } : s));
  const sentXdr = state.kind === 'sent' ? state.xdr : undefined;
  const sent = step.kind === 'sent';
  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => {
      fail(sentXdr!, { title: 'We couldn’t confirm that yet', body: 'The network may be slow. You can wait, or try again: this can only happen once, so you can’t pay twice.' });
    }, GIVE_UP_MS);
    return () => clearTimeout(timer);
  }, [sent, sentXdr]);

  const stop = (reason?: Problem) => { setProblem(reason); setState({ kind: 'idle' }); };
  const exclusively = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await action(); } finally { busy.current = false; }
  };

  const signAndSend = async ({ job, network }: JobView, { action, wallet, signer, xdr, prepared }: Unsigned) => {
    setState({ kind: 'signing', action, wallet });
    let signed: string;
    let hash: string;
    try {
      signed = wallet === 'practice' ? await signPractice(role, xdr, network.passphrase) : await sign(wallet, { xdr, payer: signer, passphrase: network.passphrase, network: network.name });
      if (!sameTransaction(signed, prepared)) throw new UnexpectedTransaction('The wallet returned a different transaction.');
      hash = await transactionHash(prepared, network.passphrase);
    } catch (err) {
      return stop(problemOf(err, wallet, network.name));
    }
    setState({ kind: 'sent', action, before: job, xdr });
    // Not awaited: the job page can move on before Horizon answers, and the next step must not be ignored.
    void submitTransaction(network.horizon_url, signed, hash).then((result) => {
      if (result.kind === 'failed') fail(xdr, problemFromStep(action, result.codes));
    });
  };

  const start = (view: JobView, action: JobAction, wallet: JobWallet) => exclusively(async () => {
    const { job, network } = view;
    setProblem(undefined);
    let unsigned: Unsigned;
    try {
      setState({ kind: 'connecting', action, wallet });
      const signer = wallet === 'practice'
        ? await openPractice(role, network.passphrase, action === 'lock' ? toStroops(job.amount_usdc) : 0n)
        : await connect(wallet, network.passphrase);
      setState({ kind: 'preparing', action, wallet });
      const { xdr, network_passphrase } = await api<Prepared>(`/job/${encodeURIComponent(job.id)}/prepare`, { method: 'POST', body: { action, signer } });
      if (network_passphrase !== network.passphrase) throw new UnexpectedTransaction('The network changed.');
      unsigned = { action, wallet, signer, xdr, prepared: await checkStep(xdr, action, signer, job) };
    } catch (err) {
      return stop(problemOf(err, wallet, network.name));
    }
    if (wallet === 'albedo') return setState({ kind: 'ready', ...unsigned });
    await signAndSend(view, unsigned);
  });
  const confirm = (view: JobView) => exclusively(async () => { if (step.kind === 'ready') await signAndSend(view, step); });
  return { step, problem, start, confirm, stop };
}
export type Stepper = ReturnType<typeof useStep>;

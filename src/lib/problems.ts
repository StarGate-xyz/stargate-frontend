import { ApiError } from './api';
import type { PaymentOutcome } from './types';
import { WALLET_NAMES, WalletError, type WalletId } from './wallets';
import { UnexpectedTransaction } from './xdr';

/** Something that stopped a payment before it was sent, in words a payer can act on. */
export type Problem = { title: string; body: string; /** False when trying again with this wallet cannot help. */ retry: boolean; link?: { label: string; href: string } };

const USDC_GUIDE = { label: 'How to get testnet USDC', href: '/docs#testnet-usdc' };
const NOTHING_SENT = 'Nothing was sent.';

const PREPARE: Record<string, Problem> = {
  INVOICE_NOT_PAYABLE: { title: 'This invoice can no longer be paid', body: `It expired, was cancelled or was already paid. ${NOTHING_SENT}`, retry: false },
  INVOICE_NOT_FOUND: { title: 'Invoice not found', body: 'Ask the merchant for a new payment link.', retry: false },
  PAYER_BLOCKED: { title: 'This wallet can’t be used here', body: `The address did not pass the payer check. ${NOTHING_SENT} Contact the merchant if you think this is a mistake.`, retry: false },
  INVALID_ADDRESS: { title: 'That address was not accepted', body: 'Your wallet shared an address that can’t pay this invoice. Switch to a regular account that starts with G.', retry: true },
  PAYER_ACCOUNT_NOT_FOUND: { title: 'This wallet is not active yet', body: 'A Stellar account needs a little XLM before it can be used. Fund it, then try again.', retry: true, link: USDC_GUIDE },
  PAYER_NO_USDC_TRUSTLINE: { title: 'This wallet doesn’t hold USDC', body: 'Add USDC to the wallet and fund it, then try again.', retry: true, link: USDC_GUIDE },
  PAYER_INSUFFICIENT_USDC: { title: 'Not enough USDC', body: 'This wallet holds less USDC than the invoice amount. Add funds or use another wallet.', retry: true, link: USDC_GUIDE },
  COMPLIANCE_UNAVAILABLE: { title: 'The payer check is unavailable', body: `We could not run a required check. ${NOTHING_SENT} Try again in a moment.`, retry: true },
  HORIZON_UNAVAILABLE: { title: 'The Stellar network is not responding', body: `${NOTHING_SENT} Try again in a moment.`, retry: true },
  RATE_LIMITED: { title: 'Too many attempts', body: `${NOTHING_SENT} Wait a minute, then try again.`, retry: true },
  NETWORK: { title: 'You seem to be offline', body: `${NOTHING_SENT} Check your connection and try again.`, retry: true },
};

const GENERIC: Problem = { title: 'That didn’t work', body: `${NOTHING_SENT} Try again in a moment.`, retry: true };

/** For any failure up to and including signing. */
export function problemBeforeSubmit(err: unknown, wallet: WalletId, network: 'testnet' | 'public'): Problem {
  const name = WALLET_NAMES[wallet];
  if (err instanceof ApiError) return PREPARE[err.code] ?? GENERIC;
  if (err instanceof UnexpectedTransaction) {
    return { title: 'We stopped this payment', body: `The transaction did not match the invoice, so it was not used. ${NOTHING_SENT} Tell the merchant before trying again.`, retry: false };
  }
  if (err instanceof WalletError) {
    const label = network === 'public' ? 'the public network' : 'Testnet';
    switch (err.problem) {
      case 'not_installed':
        return { title: `${name} was not found`, body: 'Install the browser extension and reload this page, or pay with Albedo or a mobile wallet.', retry: true, link: { label: 'Get Freighter', href: 'https://www.freighter.app' } };
      case 'rejected':
        return { title: 'You closed or declined the request', body: `${NOTHING_SENT} You can try again whenever you’re ready.`, retry: true };
      case 'wrong_network':
        return { title: `Switch ${name} to ${label}`, body: `This invoice is on ${label}. Change the network in ${name}, then try again.`, retry: true };
      case 'popup_blocked':
        return { title: `Your browser blocked the ${name} window`, body: 'Allow pop-ups for this page, then try again.', retry: true };
      case 'failed':
        return { title: `${name} reported a problem`, body: `${NOTHING_SENT} Unlock the wallet and try again.`, retry: true };
    }
  }
  return GENERIC;
}

/** For a transaction the network definitely refused. */
export function problemFromHorizon(codes: string[]): Problem {
  const has = (...wanted: string[]) => wanted.some((c) => codes.includes(c));
  const body = (text: string) => `The network refused the payment, so no USDC left your wallet. ${text}`;
  if (has('tx_too_late')) return { title: 'That took a little too long', body: body('Signing requests are only valid for a few minutes. Try again.'), retry: true };
  if (has('op_underfunded')) return { title: 'Not enough USDC', body: body('Add funds or use another wallet.'), retry: true, link: USDC_GUIDE };
  if (has('tx_insufficient_balance')) return { title: 'Not enough XLM for the network fee', body: body('Add a little XLM to your wallet and try again.'), retry: true, link: USDC_GUIDE };
  if (has('tx_insufficient_fee')) return { title: 'The network is busy', body: body('Try again in a minute.'), retry: true };
  if (has('tx_bad_auth', 'tx_bad_auth_extra', 'op_bad_auth')) return { title: 'The signature didn’t match', body: body('Check that the right account is selected in your wallet.'), retry: true };
  if (has('op_line_full', 'op_no_trust', 'op_no_destination', 'op_not_authorized')) {
    return { title: 'The merchant’s account can’t receive this payment', body: body('Let the merchant know.'), retry: false };
  }
  return { title: 'The network refused the payment', body: body('You can try again.'), retry: true };
}

/** Why a payment that reached the merchant did or did not settle the invoice. */
export const OUTCOMES: Record<PaymentOutcome, { label: string; explanation: string }> = {
  matched: { label: 'Settled the invoice', explanation: 'Right amount, on time.' },
  amount_mismatch: { label: 'Wrong amount', explanation: 'The amount differs from the invoice, so it was not marked paid. The money is in your account. Refund it from your wallet, or ask the payer to pay the exact amount.' },
  late: { label: 'Arrived late', explanation: 'It landed after the invoice expired. The money is in your account. Honour the order or refund it from your wallet.' },
  not_pending: { label: 'Invoice was already closed', explanation: 'The invoice was already paid or cancelled. The money is in your account. This is often a double payment, so you may owe a refund.' },
  sender_blocked: { label: 'Sender blocked', explanation: 'The sending address is blocked by the compliance check, so the invoice was not marked paid. The money is in your account. Get advice before you use or return it.' },
};

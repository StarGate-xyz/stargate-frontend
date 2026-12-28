import { exactAmount } from './amount';
import type { Checkout } from './types';

export const PUBLIC_PASSPHRASE = 'Public Global Stellar Network ; September 2015';

/** A SEP-0007 payment request that a mobile Stellar wallet can scan or open. */
export function paymentUri({ invoice, network }: Checkout): string {
  const fields: [string, string][] = [
    ['destination', invoice.muxed_address],
    ['amount', exactAmount(invoice.amount_usdc)],
    ['asset_code', 'USDC'],
    ['asset_issuer', network.usdc_issuer],
  ];
  // SEP-0007: a missing passphrase means the public network.
  if (network.passphrase !== PUBLIC_PASSPHRASE) fields.push(['network_passphrase', network.passphrase]);
  return `web+stellar:pay?${fields.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

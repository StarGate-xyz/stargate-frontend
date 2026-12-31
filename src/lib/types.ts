/** Shapes from the Stargate API contract (stargate-backend/docs/API.md). */
export type Merchant = { id: string; name: string; email: string; stellar_address: string | null; created_at: string };

export type Stats = {
  paid_usdc: string; paid_count: number; pending_count: number; attention_count: number;
  has_api_key: boolean; has_webhook: boolean;
};

export type InvoiceStatus = 'pending' | 'paid' | 'expired' | 'cancelled';

export type Invoice = {
  id: string; amount_usdc: string; description: string | null; reference: string | null; status: InvoiceStatus;
  /** The merchant asked to cancel; still `pending` until the ledger rules out a payment on its way. */
  cancelling: boolean; muxed_address: string; destination: string; payment_url: string; expires_at: string; paid_at: string | null;
  payer: string | null; payment_tx_hash: string | null; created_at: string;
};

export type PaymentOutcome = 'matched' | 'amount_mismatch' | 'late' | 'not_pending' | 'sender_blocked';
export type Payment = { tx_hash: string; payer: string; amount_usdc: string; outcome: PaymentOutcome; ledger_closed_at: string };

export type Network = { name: 'testnet' | 'public'; passphrase: string; horizon_url: string; usdc_issuer: string };
export type CheckoutInvoice = Pick<Invoice,
  'id' | 'amount_usdc' | 'description' | 'status' | 'cancelling' | 'muxed_address' | 'expires_at' | 'paid_at' | 'payment_tx_hash'
> & { merchant_name: string };
export type Checkout = { invoice: CheckoutInvoice; network: Network };
export type Prepared = { xdr: string; network_passphrase: string };

export type JobStatus = 'waiting' | 'locked' | 'delivered' | 'disputed' | 'settled';
export type JobOutcome = 'approved' | 'silence' | 'refunded' | 'not_delivered' | 'refereed' | 'referee_silent';
export type Job = {
  id: string; title: string; amount_usdc: string; freelancer: string; referee: string; contract_id: string; deliver_days: number; review_secs: number;
  status: JobStatus; outcome: JobOutcome | null;
  /** The money is locked, but by a client we can't work with. The job stays `waiting`. */
  problem: 'client_blocked' | null;
  client: string | null; locked_at: string | null; deliver_by: string | null; delivered_at: string | null; review_ends: string | null;
  disputed_at: string | null; referee_ends: string | null; to_freelancer: string | null; freelancer_due: string; client_due: string;
  /** When the API last read the ledger for this job. */
  synced_at: string | null; created_at: string; job_url: string; freelancer_name: string;
  /** The API's own answer to "may I start?" at the moment it replied. */
  safe_to_start: boolean;
};
export type JobView = { job: Job; network: Network };
export type JobAction = 'lock' | 'approve' | 'dispute' | 'reclaim' | 'deliver' | 'refund' | 'claim' | 'split' | 'withdraw';

export type ApiKey = { id: string; name: string; prefix: string; last_used_at: string | null; created_at: string };

export const WEBHOOK_EVENTS = ['invoice.paid', 'invoice.expired', 'invoice.cancelled'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export type Webhook = { id: string; url: string; events: WebhookEvent[]; created_at: string };
export type Delivery = {
  id: string; event_type: string; invoice_id: string | null; status: 'pending' | 'delivered' | 'dead'; attempts: number;
  response_code: number | null; last_error: string | null; next_attempt_at: string | null; delivered_at: string | null; created_at: string;
};

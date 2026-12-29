/** Code shown on the landing page and in the docs. The webhook samples are run by tests/unit/snippets.test.ts. */
export const createInvoice = (appUrl: string) => `curl ${appUrl}/api/v1/invoices \\
  -H "Authorization: Bearer $STARGATE_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order-1042" \\
  -d '{
    "amount_usdc": "12.50",
    "description": "Two bags of coffee",
    "reference": "order-1042"
  }'`;

export const VERIFY_NODE = `import { createHmac, timingSafeEqual } from 'node:crypto';

// rawBody: the request body exactly as received, before any JSON parsing.
export function verify(rawBody, header, secret, toleranceSeconds = 300) {
  const parts = String(header ?? '').split(',').map((p) => p.trim().split('='));
  const t = parts.find(([key]) => key === 't')?.[1] ?? '';
  if (!/^\\d+$/.test(t)) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > toleranceSeconds) return false;

  const expected = createHmac('sha256', secret).update(t + '.').update(rawBody).digest();
  // During a secret rotation there are two v1 values. One match is enough.
  return parts
    .filter(([key, value]) => key === 'v1' && /^[0-9a-f]{64}$/.test(value ?? ''))
    .some(([, value]) => timingSafeEqual(Buffer.from(value, 'hex'), expected));
}`;

export const VERIFY_PYTHON = `import hashlib
import hmac
import time


# raw_body: the request body exactly as received (bytes), before any JSON parsing.
def verify(raw_body: bytes, header: str, secret: str, tolerance_seconds: int = 300) -> bool:
    parts = [p.strip().partition("=") for p in (header or "").split(",")]
    t = next((value for key, _, value in parts if key == "t"), "")
    if not (t.isascii() and t.isdigit()):
        return False
    if abs(time.time() - int(t)) > tolerance_seconds:
        return False

    expected = hmac.new(secret.encode(), t.encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    # During a secret rotation there are two v1 values. One match is enough.
    return any(
        hmac.compare_digest(value.encode(), expected.encode())
        for key, _, value in parts
        if key == "v1"
    )`;

export const HANDLER_NODE = `import express from 'express';
import { verify } from './verify.js';

const app = express();

app.post('/webhooks/stargate', express.raw({ type: 'application/json' }), async (req, res) => {
  if (!verify(req.body, req.get('X-Stargate-Signature'), process.env.STARGATE_WEBHOOK_SECRET)) {
    return res.sendStatus(400);
  }
  const event = JSON.parse(req.body);
  // The same event can arrive more than once, so record it before you act on it.
  if (event.type === 'invoice.paid') {
    await markOrderPaid(event.data.reference, event.data.invoice_id);
  }
  res.sendStatus(204);
});`;

export const EVENT_BODY = `{
  "type": "invoice.paid",
  "created_at": "2026-12-28T10:15:04.000Z",
  "data": {
    "invoice_id": "0b9e5c1e-6f0e-4f43-9d0a-3f1a2b7c8d90",
    "status": "paid",
    "amount_usdc": "12.5000000",
    "reference": "order-1042",
    "payer": "G…",
    "tx_hash": "…"
  }
}`;

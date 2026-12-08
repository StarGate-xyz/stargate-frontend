# stargate-frontend

The product surface of **Stargate**, a non-custodial USDC payment processor on Stellar: a merchant dashboard, a hosted checkout page and an embeddable widget.

| Repo | Role |
| --- | --- |
| [stargate-contracts](https://github.com/StarGate-xyz/stargate-contracts) | Soroban contracts: compliance oracle, invoice escrow, 2-of-3 treasury |
| [stargate-backend](https://github.com/StarGate-xyz/stargate-backend) | NestJS API and Rust reconciler that reads the Stellar ledger |
| **stargate-frontend** (this repo) | Merchant dashboard, hosted checkout, embeddable widget |

## Status

**Not started. No application code yet.** The design below is the plan, not a description of working software.

## Planned design

- **Hosted checkout** (`/pay/:id`): the payer connects **Freighter** or **Albedo**, or scans a **SEP-0007** QR code with a mobile wallet. They sign the transaction in their own wallet, and the browser submits it straight to **Horizon**. The page only watches for confirmation. It never marks an invoice paid.
- **Merchant dashboard**: invoices, payments, webhooks, API keys.
- **Embeddable widget**: one script tag that loads a sandboxed iframe, with origin-checked `postMessage`.

Stack: Next.js (App Router), React, TypeScript strict, Tailwind.

## Contributing / security

Contribution guidelines will land with the first code. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)

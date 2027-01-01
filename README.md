# stargate-frontend

The web app of **Stargate**: a student locks the full fee for a course before the first lesson, and the tutor's page turns green. "Don't teach until it's green."

In the contract and the API, a course is called a `job`, the tutor is `freelancer` and the student is `client`. Those names are part of the deployed contract, and of the hash each payment is stored under, so they stay.

**To try it, use the one-command demo in [stargate-backend](https://github.com/StarGate-xyz/stargate-backend#try-it-one-command).** It starts this app too.

| Repo | Role |
| --- | --- |
| [stargate-contracts](https://github.com/StarGate-xyz/stargate-contracts) | Soroban contracts: payment lock, compliance oracle, invoice record |
| [stargate-backend](https://github.com/StarGate-xyz/stargate-backend) | API and reconciler that reads the Stellar ledger |
| **stargate-frontend** (this repo) | Landing page, dashboard, hosted checkout, docs |

## Status

**Testnet beta.** The pages below work and are tested against a mock of the API. Nothing here has been audited, and it is not ready for real money. The embeddable widget from the original plan is not built.

- **Courses** (`/dashboard/courses`, `/course/:id`): grey until the student's money is locked, green when it is. Each step is signed in the person's own wallet.
- **Practice wallets** (testnet only): made in the browser and filled with free test USDC, so anyone can play both sides of a course without installing anything.
- **Hosted checkout** (`/pay/:id`): pay with Freighter or Albedo, scan a SEP-0007 code with a mobile wallet, or pay by hand. The payer signs in their own wallet and the browser submits straight to Horizon.
- **Tutor dashboard**: courses, invoices, payments that didn't match, API keys, webhooks, payout address.
- **Accounts**: email and password, with a one-time recovery code instead of reset emails.
- **Docs** (`/docs`): quickstart, webhook verification and how to get testnet USDC.

## How checkout protects the payer

- The page never decides that an invoice is paid. It shows what the API reports from the ledger.
- Before a wallet sees a transaction, the page decodes it and refuses anything but this invoice's exact amount, asset and address.
- The transaction hash is computed and stored in the tab before submitting. If the connection drops, the page asks the ledger about that exact transaction, and offers another try only once it can no longer land.

## How the green light protects the tutor

- It is green only while the price is locked, there is time left to teach, and the ledger was read in the last two minutes. If Stargate can't check, the page says to wait.
- The server's clock decides, not the device's.
- The lock contract is fixed in the app. Before a wallet sees a transaction, the page builds the expected call itself and refuses anything else, even if the API sent it.

## Run it locally

You need Node 22 or newer.

```bash
npm ci
cp .env.example .env.local
npm run dev          # http://localhost:3100
```

This expects the API from [stargate-backend](https://github.com/StarGate-xyz/stargate-backend) at `API_URL`. To work without it, start the in-memory mock in another terminal and point the app at it:

```bash
npm run mock                                  # http://localhost:3101
API_URL=http://localhost:3101 npm run dev
```

| Variable | Read | Meaning |
| --- | --- | --- |
| `API_URL` | **at build time** | Where the API runs. The app serves it under its own `/api/v1`, so the session cookie is first-party. |
| `APP_URL` | at run time | Public address of this app, for link previews and code samples. Must match the API's `APP_URL`. |
| `NEXT_PUBLIC_LOCK_CONTRACT_ID` | **at build time** | Only if you deployed your own lock contract: its id. The app refuses to have anyone sign for a contract it doesn't know. |
| `PORT` | at run time | Port to listen on. The default is 3100. |

## Check your changes

```bash
npm run lint
npm run typecheck
npm test                                      # unit tests
API_URL=http://localhost:3101 npm run build   # the end-to-end tests need a build that points at the mock
npx playwright install chromium               # once
npm run test:e2e                              # starts the app and the mock by itself
```

If port 3100 is taken, set `E2E_URL` (for example `http://localhost:3170`).

`scripts/live-demo.mjs` plays a whole course in a real browser on the real testnet and records it.

If port 3101 is taken, set `MOCK_URL` (for example `http://localhost:3199`) for the tests and use the same port in `API_URL`.

## Deploy

The app is a long-lived Node server. `API_URL` is a build argument, because rewrites are fixed at build time.

```bash
docker build --build-arg API_URL=https://api.example.com -t stargate-frontend .
docker run -p 3100:3100 -e APP_URL=https://app.example.com stargate-frontend
```

Run it behind a proxy that terminates TLS and sets `X-Forwarded-For`. The app passes that header on to the API but doesn't add the client address itself, and the API limits requests per address.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)

# Contributing to stargate-frontend

## Claiming an issue

1. Pick an open issue that has no assignee. Issues labelled `good first issue` don't need knowledge of the whole system.
2. Comment on it saying you'd like to take it. A maintainer will assign you, usually within 48 hours.
3. If you go a week with no update, the issue may be reassigned. Say so if you need more time.

Every issue lists the problem, the scope, **done when** checks and what is out of scope. If something is unclear, ask on the issue before you start.

## Making a change

1. Fork, then branch from `main`.
2. Keep each pull request to a single issue, and link it (`Closes #N`).
3. Use [Conventional Commits](https://www.conventionalcommits.org/): `feat(checkout): …`, `fix(dashboard): …`, `test: …`, `docs: …`.
4. For visible changes, add screenshots in light and dark, at desktop width and at 390px.

## Checks that must pass

CI runs these on every pull request. Run them locally first:

```bash
npm run lint
npm run typecheck
npm test
API_URL=http://localhost:3101 npm run build
npm run test:e2e
```

You don't need the real API. The end-to-end tests use the mock in `tests/mock-api`. When [the API contract](https://github.com/StarGate-xyz/stargate-backend/blob/main/docs/API.md) changes, change `src/lib/types.ts` and the mock with it.

## Rules

A pull request that breaks one of these won't be merged, even if CI is green.

- The browser only calls its own origin and Horizon. No session or API token is ever readable from JavaScript.
- Checkout never says "paid" unless the API does. If it is unclear whether a payment was sent, it never invites another one.
- Amounts are strings or `bigint`. Never parse them as floats.
- No `dangerouslySetInnerHTML`, and no loosening of the Content-Security-Policy without a reason in the pull request.
- Every input has a label, every action works with the keyboard, and text contrast is at least 4.5:1. The axe checks must stay at zero violations.
- Every list has loading, empty and error states.
- Every new behaviour comes with a test, including at least one failure path.

## Security

Don't open public issues for vulnerabilities. See [SECURITY.md](SECURITY.md).

# Luckwire engineering foundations: design

Approved by the user on 2026-12-02 ("small read only").

## Why
The site works, but it was one big script with no telemetry, no live updates and only contract tests. Judges and users need it to stay reliable as giveaways pile up, and we need to see when something breaks.

## Constraints
- The chain is the backend: no database, and no server that could influence a draw.
- The contract is deployed and immutable. No redeploy, no spending of the user's gas or tokens.
- The X Layer RPC caps `eth_getLogs` at roughly 100 blocks per call (1 s blocks), so a full event-history replay is not viable from the browser.
- No build step: plain scripts, still hostable on any static host (DeWEB included).
- Deadline is 2026-12-07 23:59 UTC.

## Approaches considered
1. A full backend (indexer plus DB plus REST). Rejected: it adds a trusted server and a failure point, and contradicts "nobody can rig it".
2. Purely static. Rejected by the user in favour of (3).
3. **Picked:** a static client with a modular core, plus a thin, stateless, **read-only** API on Vercel functions that re-derives everything from the chain.

## Pieces
| Requirement | Implementation |
|---|---|
| Real-time | `core/live.js`: one poller per tab (head block every 3 s, paused while hidden), `getLogs` over the new blocks only, decoded events dispatched on a bus. Pages subscribe instead of each polling. |
| DB optimisation | `core/store.js`: giveaway snapshot cache in localStorage. Finished or cancelled giveaways are immutable and never re-read; live events invalidate only the ids they touch. |
| Monitoring | `core/rpc.js`: a JSON-RPC transport with timing, timeout, retry and failover feeding `core/metrics.js` (p50/p95, error rate, uptime). `/api/health` checks the RPC, the contract and a real circuit eval server-side. Client errors are beaconed to `/api/log` (shows in the Vercel logs). |
| Admin analytics | `#/admin` (Ops): health, usage, volume, fees, circuit-verified rate, errors, cache and flags. Full view for the owner wallet; others see the public numbers. |
| Audit log | Events seen live are kept locally (capped) and merged with the state-derived timeline. `setFee` and `transferOwnership` emit no events, so the current values are shown from state, and this limitation is stated in the UI. |
| API and docs | `/api/health`, `/api/giveaways`, `/api/giveaways/{id}`, `/api/verify/{id}`, `/api/pick/verify`, `/api/flags`; OpenAPI 3.1 at `/openapi.json`, Swagger UI at `/docs`. CORS open, CDN-cached. |
| Feature flags | `core/flags.js` reads `/api/flags`, which reads Vercel Edge (Global) Config when connected, else the bundled `flags.json`. Supports a URL override for testing. Flags: `create`, `picker`, `notifications`, `telemetry`, `banner`. |
| Notifications | `core/notify.js`: one module for toasts, a persistent inbox (bell) and opt-in browser notifications. Rules come from live events: you won, your giveaway closed or was drawn, a new entry on your giveaway, and the RPC being degraded. |
| PWA | Manifest, icons and a service worker: app shell cached, network-first HTML, `/api` and RPC never cached. How it works, Picker and proof links work offline once visited. |
| Testing | `core/fair.js` is shared by the browser, the API and the tests (single source for the seed and pick maths). `node:test` unit tests (fair maths against the netlist simulator, store, flags), API handler tests, Playwright e2e on the main routes, and the existing Hardhat tests. `npm test` runs all of these; there is a CI workflow file. |
| Maintainability | `app.js` split into `core/*` plus `pages/giveaway.js`; `app.js` becomes the router. |

## Left to the builder
Styling details, exact thresholds (degraded = more than 30% failed calls over the last 20).

# Luckwire engineering notes

The chain is the backend. The contract on X Layer holds the prizes, the entries and the draws; the site and API only read it, so neither can change who wins.

## Layout
```
contracts/Luckwire.sol      the giveaway contract (deployed 0xa26A…BF83)
circuits/                   STEP + DRAW netlists and the simulator
site/                       static site, deployed to Vercel (no build step)
  core/metrics.js           client telemetry (RPC latency, failures, errors)
  core/rpc.js               JSON-RPC transport: timeout, retry, failover
  core/flags.js             feature flags (Edge Config via /api/flags)
  core/fair.js              seed and pick rules, shared with the API and tests
  core/chain.js             ABIs, providers, circuit call
  core/store.js             giveaway cache (final giveaways never re-read)
  core/live.js              real-time: one block poller + event bus per tab
  core/notify.js            toasts, inbox (bell), browser notifications
  core/wallet.js            OKX Wallet / injected provider
  pages/                    home + picker + dashboard, giveaway, ops
  api/                      read-only API (Vercel functions)
  openapi.json, docs.html   API reference (Swagger UI at /docs)
  sw.js, manifest           PWA
tests/unit                  node:test: fairness maths vs the netlist, cache, metrics, flags, failover
tests/api                   API handlers through the dev server, mainnet reads
tests/e2e                   Playwright, desktop and phone
test/                       Hardhat contract tests (FORK=1 for mainnet-fork e2e)
```

## Commands
| | |
|---|---|
| `npm run build` | Bundle + minify the site scripts into `site/lw.min.js`, hash asset URLs, regenerate the service worker. **Run after editing anything in site/** (CI fails on a stale build) |
| `npm run dev` | Site + API locally on :8790 (mirrors Vercel routing) |
| `npm test` | Unit, API and contract tests |
| `npm run test:e2e` | Playwright, desktop and phone |
| `npm run check` | Syntax-check every script and JSON file |
| `cd site && npx vercel deploy --prod` | Deploy |

## Runbook
- **Is it up?** Open `https://luckwire.vercel.app/api/health`, which returns 503 unless the RPC, the contract and circuit #2 all answer. The Ops page (`/#/admin`) shows the same check plus this device's RPC latency and errors. The CI workflow also checks it every 30 minutes once the repo is on GitHub.
- **Client errors:** these are beaconed to `/api/log`. Read them in the Vercel dashboard under Logs, filtering by `client-error`.
- **Pause new giveaways, or show a banner, without a redeploy:**
  ```
  cd site
  npx vercel global-config update luckwire-flags --patch '[{"operation":"upsert","key":"create","value":false}]'
  npx vercel global-config update luckwire-flags --patch '[{"operation":"upsert","key":"banner","value":"Short maintenance, giveaways are safe"}]'
  ```
  Flags: `create`, `picker`, `notifications`, `telemetry` (booleans) and `banner` (text). Clients pick up changes within about a minute. To test on one device only, add `?flag.create=off` to the URL.
- **The RPC is slow or down:** the browser fails over to `rpcFallbacks` in `config.js`. The API returns 502 and the client retries. Set `XLAYER_RPC` in Vercel to point the API at another endpoint. Users get one "X Layer is slow" notification; funds are never at risk because they sit in the contract.
- **Deploying a change to the service worker's file list:** bump `VERSION` in `sw.js` so old caches are dropped.

## Performance
- One bundle (`lw.min.js`, ~91 KB minified) plus ethers, both deferred and content-hashed (`?v=`), cached for a year by the browser and precached by the service worker. Repeat visits make no asset requests.
- The theme switch is inline in index.html, so it works before the bundle arrives. Pages attach their buttons before any chain read.
- Non-critical startup (live listener, flags, footer status) runs after first paint; the footer status only polls while the footer is on screen.
- The 5,160-gate canvas redraws only changed cells and sleeps while off screen, in a hidden slide or in a background tab.
- Measured on a 4x-throttled CPU and slow network: all buttons live at 3.1 s on a first visit, 0.54 s on a repeat visit, with 0 ms of idle main-thread work on home.

## Known limits
- The X Layer RPC caps `eth_getLogs` at about 100 blocks per call, so the live layer only follows new blocks. History comes from contract storage (`count`, `giveaway`, `picks`), which is complete.
- `setFee` and `transferOwnership` don't emit events, so the audit trail shows their current values only.

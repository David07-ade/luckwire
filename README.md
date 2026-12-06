# Luckwire

Provably fair giveaways for X, on X Layer.

When someone runs a giveaway on X, nobody can see how the winner is picked. The host can pick a friend, re-roll, or slip in one more wallet. Luckwire takes the pick away from the host:

1. The host locks the prize in the Luckwire contract (OKB, USD₮0 or USDC).
2. Wallets enter, and the host can add the wallets that replied on X.
3. Entries close. The seed comes from the hash of a block two blocks later, which doesn't exist yet when entries close.
4. Anyone presses draw. A circuit we built on **TapeOut** computes `seed mod entries` and picks the winner. The winner is paid in the same transaction.
5. Anyone can re-run the circuit on the proof page and get the same winner.

Site: https://luckwire.vercel.app · X: [@luck_wire](https://x.com/luck_wire)

## On X Layer mainnet (chain 196)

| | Address |
|---|---|
| Luckwire contract | [`0xa26AfF69c0f1b978A8aa00F40c57AfE5ca5CbF83`](https://www.oklink.com/xlayer/address/0xa26AfF69c0f1b978A8aa00F40c57AfE5ca5CbF83) |
| TapeOut circuits contract (Luckwire CPU) | [`0x4Cf4eDeA8d17635dE3289AfE6D32E884Cea93937`](https://www.oklink.com/xlayer/address/0x4Cf4eDeA8d17635dE3289AfE6D32E884Cea93937) |
| Circuit IDs | STEP = 1, DRAW = 2 |

## The circuits

Both circuits are built from NAND gates in [`circuits/luckwire.js`](circuits/luckwire.js) and published through TapeOut.

- **STEP** (215 NAND gates) computes one step of long division: `(2·rem + bit) mod n`.
- **DRAW** chains 24 references to STEP, one per seed bit with the most significant bit first. It computes `seed[24] mod n[16]`. Flattened, that's 5,160 gates and about 13.9M gas per eval, under the 16M per-transaction cap.

## The contract

All of the logic is in [`contracts/Luckwire.sol`](contracts/Luckwire.sol).

- `create` locks the prize. `enter` and `addEntries` add wallets while the giveaway is open. `cancel` only works while there are no entries.
- `close` freezes the entry list (`entriesHash`) and sets `seedBlock = block.number + 2`. The host can't add anyone after that (`EntriesClosed`).
- `draw` can be called by anyone after the seed block. The seed is `uint24(keccak256(blockhash(seedBlock), id, k, entriesHash))`. The DRAW circuit gives `seed % pool`, and a sparse Fisher-Yates shuffle turns that into an entry, so the same wallet never wins twice. It picks one winner per call and pays out right away.
- The circuit is the rule, and Solidity re-derives the same number as a guard. If the circuit ever disagrees or fails, the draw uses the Solidity result and emits `CircuitFallback`, so a prize can never get stuck.
- If nobody draws within 256 blocks, the old block hash is gone. `draw` then picks a new future block (`Rearmed`) instead of letting anyone choose.
- **Revenue:** 1% fee per prize, taken at payout. It's capped in the contract at 5%.

## Run it

```bash
npm install
npx hardhat test                       # contract + circuit tests
FORK=1 npx hardhat test test/fork.e2e.js   # full run against the real TapeOut contracts on a mainnet fork
npm test                               # unit + API + contract tests
npm run dev                            # local site
```

The site in `site/` is static HTML and JS (ethers v6) with a few read-only Vercel functions in `site/api/`: share cards, giveaway data, and proof checks. API docs are at https://luckwire.vercel.app/docs. [`docs/ENGINEERING.md`](docs/ENGINEERING.md) has the runbook.

## Demo

The 3-minute walkthrough was filmed on a local copy of X Layer mainnet, using the real Luckwire contract and TapeOut circuits with test wallets. Its project files are in [`brand/demo/final/video`](brand/demo/final/video). In that run, 10 wallets entered, the seed was 2,983,346, and 2,983,346 mod 10 = 6, so entry #7 won 4.95 OKB. The film also shows the contract rejecting the cheats: adding entries after close, drawing early, and drawing twice.

Built for the OKX X Layer TapeOut hackathon.

# Review: "We tried to rig our own giveaway"

Output: `brand/demo/luckwire-cant-rig-it.mp4`, 1920x1080, 30 fps, 78.4 s, silent by the person's rule (no music).

## Creative calls
- One storyline, agreed in chat: play the dishonest host and try five tricks on camera; every rejection is a real mined transaction.
- Footage is the real site driving a local fork of X Layer mainnet (same Luckwire contract address, real TapeOut circuit #2), recorded by `scripts/demo/record.js`.
  Every hash, block and address in the film is generated from `footage/log.json` by `build.cjs`; nothing typed by hand.
- The seed block was mined empty (0 transactions) on purpose: the host's cheat transactions land before or after it, never in it.
- The friend is shown by address (0x7099…79C8) rather than entry number, because the site shows 1-based entry numbers and 0-based chips.
- The film says plainly, at the start and the end, that it was recorded on a local fork with test wallets.

## Measured
- `hyperframes check`: 0 errors. Kept warnings: `film_silent` (person's rule), `nested_media_start_basis_ambiguous` (draw-m1 start is scene-local on purpose).
- Review sheets, seams, phone width, and spot frames at every highlight (friend chip, seed pill, winner/friend chips, rerun line).
- Winner chip position is detected from the still (orange pixels), so the boxes follow the page scroll.

## Not checked
- Nobody listened to it (there is no sound).

## Weakest shot and next step
- The tricks terminal is dense (13 lines by the end). With more time: collapse finished tricks to one line each.

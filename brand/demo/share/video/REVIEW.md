# Review: "Every giveaway link gets a live card"

Output: `brand/demo/share/luckwire-share-cards.mp4`, 1920x1080, 30 fps, 50.3 s, music + effects (user asked for sound).

- Footage and cards are real: `scripts/demo/share.js` ran one giveaway on a local fork of X Layer mainnet (real Luckwire contract and TapeOut circuit, test wallets) and saved the actual `/api/og` card at 0, 4, 9 and 13 entries, after close and after the draw. The share texts are the real X intent URLs the site's buttons opened.
- Music: catalog track (also used in the repro-fix film), entered at its first strong beat; scenes cut on bar lines at 124 bpm. Effects: bundled Pixabay set (click on real clicks, pops on card changes, whoosh on cuts, one riser into the impact at the moment the draw lands).
- Measured: `hyperframes check` ok (0 errors); loudness -16.3 LUFS, true peak -1.3 dBTP, no clipping. Not listened to by a person.
- Rebuild: `node build.cjs && npx hyperframes render`, then the loudness pass (volume +4.8 dB, limiter at 0.8).

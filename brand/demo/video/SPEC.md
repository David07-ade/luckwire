# Luckwire: "We tried to rig our own giveaway"

GOAL:    a viewer on X finishes believing a Luckwire host can't steer the winner, because they watched every trick fail on the real contract.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps, silent (the person's rule: no music). X autoplays muted anyway.
TIME:    76 s x 30 = 2280 frames.

LOOK:    the Luckwire site itself. Ground #F5F3FA (flat, no texture). Ink #1A1038 for every word and line.
         One accent, orange #FF6A1F: only on rejections (✕ lines), the winner, and the final URL.
         Display: Bricolage Grotesque 750, headline 60 px (5.6% of height), tracking -3.5%; kicker 30 px 650 #5B5577.
         Terminal: Martian Mono 26 px on #1A1038, radius 22, the site's soft shadow (0 30 60 -30 rgba(26,16,56,.35)).
         Medium: real screen recordings of luckwire (recorded at 1280x720 @1.5x = 1920x1080) in a white window
         1408 x 792 at (256, 228), radius 22, hairline #DCD7EA. The 3D clay crowd from the launch poster bookends the film.
OBJECTS: the giveaway page (prize, entries, draw card), the host's console (a dark terminal card listing the exact call,
         the contract's error name, block and tx hash), the friend's chip 0x7099…79C8, the winner's chip 0x15d3…6A65.

MOTION:  headline words blur in 6 px -> 0, 0.13 s each, 0.067 s apart, no translate; swaps blur out 8 px in 0.18 s.
         Window enters once (setup): scale .97 -> 1, opacity 0 -> 1, 0.6 s expo.out. Terminal: y 30 -> 0 + opacity, 0.45 s expo.out.
         Commands type with steps(n) at ~35 chars/s. Highlights: scale 1.08 -> 1, 0.25 s power3.out, then dead still.
         Punch-ins: 0.8 s power2.inOut on a wrapper inside the window. No bounce, no loops, no floating.

SHOTS (film seconds):
  0.0-5.5   hook     "We tried to rig our own giveaway." + "So my friend would win. Five tricks, on camera." + fork note. Clay crowd slides in right.
  5.5-13.5  setup    host fills the create form and locks 5 OKB (host.mp4 0.3 s @2.4x).
  13.5-21.5 entries  ten wallets enter live (host.mp4 20.6 s @3.2x); friend chip 0x7099…79C8 boxed at 5.6 s.
  21.5-28.5 trick 1  cancel and restart -> WrongStatus (real tx, block 77,603,476).
  28.5-34.5 close    host locks entries (allowed); status shows "Waiting for seed block 77603482" -> boxed.
  34.5-49.5 tricks   draw early -> TooEarly (block 481) / seed block 482 mined with 0 txs / add friend -> EntriesClosed / friend enters -> EntriesClosed.
  49.5-58.5 draw     a stranger presses Draw; the draw card runs and lands; punch-in; winner boxed orange, friend boxed ink.
  58.5-63.5 trick 5  draw again -> WrongStatus.
  63.5-70.0 rerun    "Run the circuit again now" -> "The circuit returned 2 again. Same winner." boxed.
  70.0-76.0 outro    "Luck you can check." + luckwire.vercel.app + honest recording note; crowd returns.

BANNED:  dark void ground, glow, gradients, glass, centred everything, corner logos, frame borders/brackets, traffic-light dots on the terminal,
         titles that drift after landing, click rings added in edit, any claim the footage doesn't show (all numbers come from footage/log.json).
QA:      t=2.5 hook readable; 9 form + caption; 19.5 friend box on the right chip; 25 trick 1 terminal fully typed; 32.5 seed-block box;
         38, 45, 49 terminal lines; 55, 57.5 winner/friend boxes on the right chips; 61 trick 5; 68.5 rerun box; 74 outro + note readable.

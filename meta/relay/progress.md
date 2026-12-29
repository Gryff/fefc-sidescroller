# Relay baton

One agent holds this at a time. Read it all before starting; update it before handing back.

## Goals
1. Boss animation fix (`src/systems/boss-animation.ts` animates the first enemy, a walker, not the boss)
2. Win / lose / restart states (today: death freezes the loop, boss death does nothing)
3. Audio: critique and refine `audio.md`, then implement it
4. Bring outdated docs in line with the code (`spec.md`, `level-design-research.md`, plan files)

## Rules
- Stay inside your leg. Note out-of-scope finds under "Open issues" instead of fixing them.
- Before handing back: `npm run typecheck && npm run lint && npm test && npm run build` all pass, with no new lint warnings.
- Do not commit, push, or touch git history. The head agent reviews and commits.
- Dev servers: use `--strictPort` on your own port, and check that it is stopped before handing back (`npx vite &` leaves a child behind when only the parent is killed).
- No new runtime dependencies. Match the existing code style; keep it simple.
- Report honestly: say what you did not verify.
- Append a leg entry: what changed, decisions and why, how it was verified, advice for the next runner.

## Legs
| # | Task | Status |
|---|---|---|
| 1 | Boss animation fix | done |
| 2 | Plan win/lose/restart | done |
| 3 | Implement win/lose/restart | done |
| 4 | Review and improve leg 3, in a real browser | done |
| 5 | Critique and refine audio plan | done |
| 6 | Implement audio | done |
| 7 | Review and improve leg 6, in a real browser | done |
| 8 | Docs sync | done |

## Open issues
All of these are now listed in `spec.md`.
- `WORLD.groundY` is fixed at page load, so the level sits at the wrong height after a resize or rotation. Already listed in `spec.md`; restart does not change it.
- A health pickup collected on the tick the player dies would refill the bar behind "GAME OVER". Not reachable in level 1: its only health pickup is out of reach of anything harmful.
- `createCanvas` sets `imageSmoothingEnabled = false` before the first `resizeCanvas()`, and setting the canvas size resets it, so sprites are drawn smoothed. (Leg 4, found by reading the code.)

## Leg log

### Leg 1: boss animation fix
**Changed**
- New `BossTag` type (`components.ts`) and `bossTag` store (`stores.ts`), listed in `allStores`, so `resetStores`, `destroyEntity` and `entitiesWith` cover it automatically.
- `createBoss` sets `bossTag` as well as `enemyTag` (still needed for projectile damage and health bars).
- `updateBossAnimation` queries `bossTag` + `sprite`.
- Tests: new `boss-animation.test.ts` (walker spawned before boss; walker untouched after boss is destroyed). Tag assertions added to the existing boss and walker cases in `level-loader.test.ts`.

**Verified**
- Both new animation tests fail with the old `enemyTag` query and pass with the fix.
- typecheck, lint, test and build pass; the only lint warning is the existing one in `projectile.ts`.
- Not checked in a browser.

**For legs 2 and 3**
- `updateHealthDamage` destroys the boss at 0 health, which clears its `bossTag`. An empty `bossTag` therefore means "boss dead", but also "level never had a boss": avoid an instant win in boss-less levels.
- The boss and player can die in the same `updateHealthDamage` call (projectile kills boss, a walker or spike kills the player). Decide which wins.
- `resetStores` does not touch `GameState`; a restart must also reset `state.boss` (`elapsed`, `frame`), or a new boss starts out of step with it.

### Leg 2: win/lose/restart plan
**Changed**
- New `meta/plans/game-states.md`. No source changes.

**Key decisions** (reasons are in the plan)
- `phase: "playing" | "won" | "lost" | "restarting"` replaces `gameRunning`. The loop never stops.
- After the end the world keeps moving, but input, collision and damage are off.
- Win is a `bossDied` event from `updateHealthDamage`. If both die on one tick, the player wins.
- Restart is Enter or an on-canvas button (touch), never Space. No timed lockout.
- `restarting` skips update and render, so the last frame stays on screen while the level respawns.

**Verified in headless Chromium**
- Re-spawning level 1 takes 1 to 11 ms on the dev server (5 runs at each of 2 viewport sizes), so no image cache is needed.
- The canvas offset, and the text widths at 320 px.
- The `death` row exists in all four player layers (composited and viewed).
- The design itself is not built or tested. Typecheck, lint, test and build still pass (source unchanged).

**For leg 3**
- Main trap: input handlers currently capture nested state objects, which go stale after a restart. Pass `state` and read from it inside each handler.
- Read `bossTag` before `destroyEntity`. Keep `updateInvulnerability` running after the end.
- Playwright is global: `require("/opt/node22/lib/node_modules/playwright")`.

### Leg 3: win/lose/restart implementation
**Changed**
- As listed in the plan, with no deviations. New: `src/game-state.ts`, `src/rendering/overlay.ts`, and tests for game state, overlay, keyboard and sprite animation. `health-damage.test.ts` has new `bossDied` cases.
- `restartGame` logs a failed respawn with `console.error`, then returns to the previous outcome.

**Verified**
- typecheck, lint, test (137) and build pass; the only lint warning is the existing one in `projectile.ts`.
- Headless Chromium, dev server, no console errors or failed requests:
  - 1280x720: lose, Enter, win, Enter. Both restarts gave one player, full health, boss and all 6 pickups back. Space after a loss did nothing. After a restart, one Space press fired one projectile, to the right, and it killed the boss.
  - Died with Right and Up held: the player stayed put, with the death animation on its last frame.
  - 320x568 touch: a tap just above the RESTART button did nothing, a tap on its bottom edge restarted, and FIRE worked afterwards.
  - Win and lose overlays viewed on desktop, lose overlay on touch.
- To force an outcome, the script set health to 1 and moved the player next to a spike or the boss.

**Not verified**
- The rest of the plan's browser checklist: 568x320, resize and rotate, throttled network, winning during i-frames, Enter held or pressed rapidly, joystick after restart, 5 restarts, non-zero score on the overlay.

**For leg 4**
- `game-loop.ts` gating and the event handlers have no unit tests, so probe those hardest.
- Starting point for a browser script: `/tmp/claude-0/s/062521206277/scratchpad/smoke.cjs` (expects a dev server on port 5247).
- Audio hooks: `endGame` call in `game-loop.ts`, `onRestart` in `main.ts`. `onRestart` is only called when the game is over.

### Leg 4: review of win/lose/restart
**Result:** no defects found in leg 3's phase, overlay or restart logic. The defects were in touch input and page layout, and all existed before leg 3.

**Fixed**
- Joystick and fire hit areas were 23 px too high. They now share `toCanvasPoint` with the restart button.
- A finger resting on FIRE shot when another finger landed. `touchstart` now uses `changedTouches`.
- Releasing the joystick left the player running until the next input. Release now clears the player's input.
- After rotating from landscape to portrait in mobile emulation, the canvas was 447x687 on a 320x568 screen, clipping the score and joystick. `#app` now has `overflow: hidden`.
- New `touch.test.ts` (9 tests). `game-states.md` corrected to match.

**Verified in headless Chromium, dev server**
- All 11 items of the plan's checklist pass, at 1280x720, 320x568 and 568x320, with screenshots viewed.
- Full playthroughs with real input only: keyboard win (17 s), restart, loss on spikes, restart; touch win at 390x844, then restart.
- The hit-area, resting-finger and rotation failures were reproduced on the old code with the same scripts.
- Also checked: a sprite that fails to load during restart returns to the overlay, and the next Enter works.
- With the cache off and a slow network, restart took 1.3 s. The overlay stayed up with no blank frame, but nothing shows that it is loading. With the normal cache, restart needs no network.

**Not verified**
- Real phones, Safari and Firefox. Rotation was tested by resizing an emulated mobile viewport.

**For legs 5 to 7**
- Keyboard and touch both reach `onFire` and `onRestart` in `main.ts`, so sounds need no code in the input files, except perhaps to unlock audio on the first gesture.
- Holding Space fires on every key repeat, so a shoot sound can overlap itself quickly.
- Reusable scripts in `/tmp/claude-0/s/062521206277/scratchpad/leg4/`: `desk.cjs`, `touch.cjs` and `play.cjs`; dev server on port 5248. CDP's `touchEnd` lifts the fingers you list, not the ones you leave out.

### Leg 5: audio plan
**Changed**
- Rewrote `audio.md`. No source changes. It opens with a table of what changed from the first draft and why.

**Key decisions** (reasons are in the plan)
- A committed Node script generates original WAV files. No runtime synthesis, no mp3.
- Systems return events; the game loop and `main.ts` play the sounds.
- Music is one channel: level loop, win jingle, lose jingle. Restart plays the level music from the start.
- Unlock listeners are never removed. Mute is M plus a DOM button that acts on `pointerdown`.
- Landing uses time in the air, not a `grounded` transition.

**Verified with prototypes in headless Chromium**
- Loop seam at 44.1 and 48 kHz, peaks of stacked sounds, unlock by key and by touch, mute, hide and show, missing file, no `AudioContext`, and `localStorage` throwing.
- Landing: the real physics and platform systems, simulated at frame rates from 10 to 240 fps.
- mp3 and m4a files made with ffmpeg also looped cleanly in Chromium, which trims the padding. Other browsers were not tested, so WAV is the safe choice, not a proven necessity.
- Tab hiding was simulated by overriding `document.hidden`.
- typecheck, lint, test and build pass.

**Not verified**
- How anything sounds: levels and pitches were only measured. Nothing was tested in Safari, in Firefox or on a phone. The changes to the game itself are not built.

**For leg 6**
- Working prototypes in `/tmp/claude-0/s/062521206277/scratchpad/leg5/`:
  - `generate-audio.mjs`: all 11 sounds, including the music. Copy it to `scripts/`; by default it writes to `public/audio`.
  - `audio.ts`: passes this repo's lint and typecheck when placed in `src/`.
  - `live.cjs` with `page.ts` (unlock, mute, failures), `proto.cjs` (seam), `mix.cjs` (clipping), `land.ts` (landing).
- `page.evaluate` in Playwright counts as a user gesture and unlocks audio, which hides autoplay bugs. The plan's checklist explains how to avoid it.
- `health-damage.test.ts` compares the whole result with `toEqual` in two places, so new fields break those until updated.

**For leg 8**
- `spec.md` lists sound effects and music as not done. Section 7 of `meta/plans/game-states.md` mentions a restart sound; the audio plan has none.

### Leg 6: audio implementation
**Changed**
- As listed in `audio.md`. New: `scripts/generate-audio.mjs`, 11 WAV files in `public/audio/` (1.6 MB), `src/audio.ts`, `src/input/audio-controls.ts`, `src/systems/landing.ts`, and a test file for each of the three modules.
- No system imports audio. `game-loop.ts` and `main.ts` play every sound.

**Deviations** (also in the plan)
- The generator reseeds its noise for each sound, so removing one sound leaves the other files unchanged.
- Audio is suspended at startup if the page is already hidden.
- The sound button ignores the right and middle mouse buttons.

**Verified**
- typecheck, lint, test (204) and build pass; the only lint warning is the existing one in `projectile.ts`.
- Two generator runs gave byte-identical files.
- Final files in Chromium: seam step 0.007 at most, 0.2 ms of quiet; boss fight mix peaks at 0.84.
- Smoke test, headless Chromium, dev server, no console errors. The only warning is Chrome's own "AudioContext was not allowed to start".
  - Before any gesture: context suspended, frames drawn. A key press starts the music; on touch, lifting the finger does.
  - Recorded `start()` calls match the events for all 8 effects, win, lose and restart. Holding Space for 3 s played 32 shots.
  - M and the button mute to zero output, including with a finger on the joystick. Muting survives a reload. Space after using the button still fires.
- Button viewed at 1280x720 and 320x568, and on the lose overlay at both of those and 568x320. It covers nothing.

**Not verified**
- How anything sounds, Safari, Firefox and real phones.
- In the real game: checklist items 10 (hidden tab) and 11 (blocked or slow files, no `AudioContext`, `localStorage` throwing), five restarts, and `land` over 10 s on a platform. Unit tests cover parts of these with fakes.

**For leg 7**
- `/tmp/claude-0/s/062521206277/scratchpad/leg6/smoke.cjs` records every sound by file name; it expects a dev server on port 5250. `seam.cjs` and `mix.cjs` there check the files.
- Probe hardest: the wiring in `game-loop.ts` and `main.ts`, which has no unit tests; a failed restart (music should stay off); hiding and showing the tab quickly.
- Shots travel about 2 s before leaving the screen, so a late `enemy-hit` in a script can be real.
- The music is quiet next to the effects by measurement. Someone should listen and adjust the volumes in `src/audio.ts`.

**For leg 8**
- `spec.md` still lists sound as not done. The M key is not mentioned anywhere the player can see.

### Leg 7: review of audio
**Fixed**
- Slow sound files delayed the game: with each held for 10 s by a real server, the first frame took 10.2 s. They filled the browser's connections, so the background and joystick images waited. `main.ts` now creates the audio after `loadAssets()`; the first frame takes 0.2 s. Leg 5 missed this, probably because delays added in Playwright do not occupy connections.
- The coin sound had the pitches of the Super Mario coin, and the win jingle started with the "Charge!" fanfare. Both have new notes. The lose jingle had no note marking it as minor; it now has one.
- Volumes, from loudness after the compressor: music 0.3 to 0.4, `land` 0.2 to 0.25, `health` 0.4 to 0.3, win 0.5 to 0.4, lose 0.5 to 0.45. Win was 8 dB louder than the music and is now 4 dB louder.
- New `game-loop.test.ts` (7 tests) covers the sound calls in the loop. `audio.md` corrected to match.

**Verified in Chromium**
- `audio.md` checklist items 1 to 11 pass on the dev server and the production build; item 12 was viewed on the dev server. On the build, game events ran on a small test level with real key presses.
- Tab hiding used real tabs (headed Chromium), including six quick hide/show pairs and a quick sequence ending hidden.
- Failed restart at three different points: overlay returns, no sound. The retry starts the music. Seven restarts in a row leave one looping source.
- Leg 4's `desk.cjs`, `touch.cjs` and `play.cjs` all pass on the final code.
- Boss fight mix peaks at 0.88. Every sound at one instant reaches 1.05, up from 0.98; play cannot produce that.
- Music by its note data: all in A minor except G# over the E chord, and the melody fits the chords.
- typecheck, lint, test (211) and build pass, with only the existing lint warning.

**Not verified**
- How anything sounds. The level melody matches no tune I know, but that is a judgement from the notes, not a search.
- Safari, Firefox and real phones.

**Left as is**
- If M is the very first key pressed, about 30 ms of faint music (peak 0.04) can escape before the mute takes hold.
- Mute uses the typed letter, so on keyboard layouts without a Latin M only the button works.
- The order of audio and image loading in `main.ts` has no unit test, only the browser script.

**For leg 8**
- Scripts in `/tmp/claude-0/s/062521206277/scratchpad/leg7/`: `gaps.cjs`, `slow.cjs`, `hide.cjs` (run with `xvfb-run`), `loud.cjs`, `smoke.cjs`.
- Section 7 of `game-states.md` is out of date: there is no restart sound; the level music starts again.
- The M key is still not mentioned anywhere the player can see.

### Leg 8: docs sync
**Changed** (docs only)
- `spec.md`: feature statuses, stale descriptions, and the "To Fix" list. Two fixed items removed; the open issues above added, plus missing on-screen controls and gravity on vertical walkers.
- `level-design-research.md`: statuses, file names, pickups, boss and collision layers. The proposed JSON is replaced by the format the loader accepts, with a list of differences.
- `audio.md`, `meta/plans/game-states.md`: marked implemented. Section 7 of `game-states.md` no longer mentions a restart sound.
- `enemy-plan.md`, `obstacles-plan.md`, `level-loader-plan.md`, `collision-detection.md`: a short status note at the top; the plans themselves are unchanged, except that the "Status" heading in `collision-detection.md` now says "(when written)".

**Verified**
- Statements were checked by reading the source, the level file and the tests.
- Setting the canvas size turns image smoothing back on: confirmed in headless Chromium, on a bare canvas.
- typecheck, lint, test (211) and build pass.

**Not verified**
- Measured figures in `audio.md` (loudness, peaks, seam) and `game-states.md` (respawn time, text widths) were left as earlier legs recorded them.

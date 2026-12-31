# Relay baton: next steps

Follow-up to `ecs-cleanup.md` (PR 30). One agent holds this at a time. Read it all before starting; update it before handing back.

## Goal
Make the game fair, playable on a phone, and more than one level long. Working order: fix what a player hits first, then prepare the code for more levels, then add content.

## Rules
- Stay inside your leg. Log other finds under "Open issues" instead of fixing them.
- Do not commit, push, switch branches or touch git history. The lead agent reviews and commits. Do not start subagents. Do not ask the user questions: choose the simplest sensible option and log it under "Decisions".
- Before handing back, typecheck, lint, tests and build all pass with no lint warnings (baseline: 239 tests). They are independent, so run them at the same time and read each exit code:
  `npm run typecheck & npm run lint & npm test & npx vite build --outDir "$(mktemp -d)" & wait` (`wait` hides exit codes, so read the output)
- Check anything a player can see or feel in a real browser with `.claude/skills/playtest/SKILL.md`, on desktop and emulated touch. Look at the screenshots.
- Keep slow work short without skipping any check: run independent parts (desktop and touch, separate scenarios) at the same time, a few at once so the machine is not overloaded. Scripts should finish in about a minute, unless a reliable answer needs longer.
- Never weaken or delete a test to get green. When an API goes away, move its behavioural assertions to the replacement. Prove that new tests can fail.
- No new dependencies. Match the existing style; prefer the simplest thing.
- Update docs that describe current behaviour (`spec.md`, `audio.md`, `level-design-research.md`, the playtest skill) if your change makes them wrong, and remove "To Fix" items you fixed. `meta/plans/*` and the older relay files are history: leave them.
- Stop only processes you started, by PID. Scratch files stay out of the repo, in a new subfolder of the scratch directory named after your leg; do not overwrite other files there. Before deleting something you did not create, look at what it holds.
- Report honestly: say what you did not verify.
- Append a short leg entry: changed, decisions and why, how verified, advice for the next runner. Set your row's status to `ready for lead`.

## Legs

| # | Task | Status |
|---|---|---|
| 1 | Make the first spike fair | done |
| 2 | Crisp sprites | done |
| 3 | Resize and rotation | done |
| 4 | Level parser | done |
| 5 | `World` class | done |
| 6 | Start menu, pause, controls shown | done |
| 7 | Level progression and level 2 | done |
| 8 | Speed and damage power-ups | done |
| 9 | Saved high score | done |
| 10 | Independent review and full playtest | done |

### Leg 1: first spike
The spike at x 720 in level 1 is nearly impossible to clear, because of the platform at x 850 (see "To Fix" in `spec.md`). Moving it to x 680 cleared only 3 of 6 starts. Measure several layouts, moving the spike or the platform, with starts 3 px apart, from the ground and from the first platform. Pick one about as forgiving as the other two spikes, measured the same way. Coins must stay reachable. Record the numbers.

### Leg 2: crisp sprites
Setting the canvas size turns image smoothing back on. Turn it off after every resize. Check that sprites look crisp and nothing (background, joystick, text) looks worse; if something does, smooth only that. Also give `canvas.ts` clear errors in place of its unsafe DOM casts.

### Leg 3: resize and rotation
`WORLD.groundY` is set once at page load. After a resize or rotation, everything must sit at the right height, with the camera in range, on-screen controls and overlay in place, and nobody falling through a floor or being hurt by the change. Include entities in mid-air, vertical patrol origins, projectiles, and resizing during a restart or after the end. Consider keeping the simulation in ground-relative coordinates and applying the ground offset only when drawing, if that is simpler than shifting every entity. Check short landscape phones (568x320): a jump from a platform must stay mostly on screen (at 844x390 it leaves the top today), for example by scaling the view or a smaller ground offset, without changing jump physics.

### Leg 4: level parser
Replace `validateLevel` with a parser that builds `LevelData` field by field and rejects anything malformed, with an error naming the file's bad field (for example `entities[3].patrol.speed`). Resolve y positions there if leg 3 still needs resolving, so no spawn helper has to. A test must parse every file in `public/levels`. Give vertical walkers the `flying` tag, as they still get gravity.

### Leg 5: `World` class
A `World` owns all component stores and the entity counter; systems take a `World`; `entitiesWith` becomes `world.query(...)`. Tests build a fresh one, and no module-level game state is left in the stores. Restart should build the new level in a new `World` before dropping the old one, so a failed restart loses nothing. No change a player can notice. The playtest skill reads the stores by importing them: give it an equally easy way that is not in production builds, and update it.

### Leg 6: menu, pause, controls
- A start screen before the first level showing the title and controls (keys on desktop, touch hints on touch), started by key or tap. Audio must still unlock on that gesture.
- Pause with P or Escape and an on-screen button on touch; pause automatically when the page is hidden or loses focus. While paused, nothing moves, timers do not run, held input is dropped and music is suspended. Resuming must not jump.
- Mention M for sound. Everything fits at 320x568 and 568x320 and covers no existing control. Also remove the canvas margin and border that push its lowest 23 px off the window.

### Leg 7: levels
Winning a level with another after it offers the next one; score carries over; winning the last one is the final win. Restart after a loss restarts the current level with the score it was entered with. Player health is full at each level start. Add `level-2.json`: longer or harder than level 1, using only existing entity types and art, with every jump measured as fair and a bot that finishes it. A failed level load must leave a way to retry. Update the playtest skill for both levels.
Also, from leg 6's open issues: screen buttons work with a mouse; a touchscreen laptop also learns the keys; the player is always drawn while paused; a four-digit score does not touch the pause button at 320 px. In level 1, make the second spike clearable from the platform before it if that is a small move, measured as in leg 1.

### Leg 8: power-ups
`speed` and `damage` pickups with a time limit, as in `level-design-research.md`. Components plus a small system for expiry; taking a second one refreshes the time and does not stack. Timers stop while paused and clear on restart and level change. The player must be able to tell the kinds apart and see one is active; draw simple shapes or tints rather than adding art files. Place them in the levels, and re-check that jumps are fair at boosted speed.

### Leg 9: high score
Keep the best score in `localStorage`, which may throw or hold junk (see how `audio.ts` treats it). Show it on the start and end screens, and say when it is beaten. Decide whether losing counts, and log it.

### Leg 10: review
Fresh eyes on the whole diff against `origin/main`, then a full browser playtest: both levels, win, loss, restart, pause, rotation, power-ups, high score, desktop and touch, plus the production build. Fix what you find, small and in scope. Check that `spec.md` matches the game.

## Open issues
- A turn and a shot pressed between the same two ticks fire in the old direction (from `ecs-cleanup.md`).
- Nobody has listened to the audio, or tried a real phone, Safari or Firefox. Only the user can.
- Nothing on screen says which level is being played, except the "LEVEL 1 CLEAR!" screen (leg 7).
- The coins at x 850 and x 1600 can in practice only be taken by turning back, as each floats over a platform just after a spike (leg 1 log).
- The background strip has visible seams where its three pictures meet (seen in leg 2, not new).
- A patrolling walker pushed against a platform never turns round, and a vertical one whose range passes y 0 sinks into the ground. Neither is rejected when a level loads (leg 4, found by reading the code).

- Level 2: a boosted player who climbs back onto the wall at x 2660 and jumps off its right half lands on the pit spike. Optional and backwards, so left (leg 8).
- A next level whose download hangs, rather than fails, shows "Loading..." with no way out but reloading the page, which loses the run. `fetch` and image decoding have no time limit (leg 10, from the code).
- P or Escape while a level loads does nothing, so play starts when it is ready. Leaving the page does pause (leg 10).

## Leg log

### Leg 1: first spike
- **Changed:** the first spike in `level-1.json` moved from x 720 to x 695. Nothing else in the level moved. Updated the example in `level-design-research.md` and removed the "To Fix" item from `spec.md`.
- **Measured in the browser** (60 fps, enemies removed, running right, takeoff points 3 px apart; the ground range is 109 to 46 px before the spike, the platform range is the last 55 px of the platform before it):

  | Spike | Ground | Platform |
  |---|---|---|
  | first, x 720 (before) | 0/22 | 1/19 |
  | first, x 695 (now) | 8/22 | 13/19 |
  | second, x 1450 | 9/22 | 0/19 |
  | third, x 2200 | 9/22 | 11/19 |

- **Layouts compared** in a script running the real systems at a steady 60 fps, takeoff points 0.25 px apart. Width of the takeoff zone that clears, ground / platform: x 720 2.75 / 4.5 px; x 680 19 / 52; x 690 29 / 42; **x 695 29.25 / 37**; x 700 29.25 / 32; second spike 29.25 / 0; third 29.25 / 32. With x 695, frame times varied by 10% gave 28 / 36. Moving the platform to x 860 or 870 gave no wider ground zone.
- **Decisions:** x 695, not 700: at 700 a player stopped by the platform's side touches the spike's edge with no gap; 695 leaves 5 px. Below about 694 the ground zone shrinks, as early jumps hit the first platform from below. The platform stayed because moving it 10 px right makes it unreachable from the first platform.
- **Coin at x 850:** still reachable, but in practice by turning back: a jump leftwards from the ground beyond the platform took it from 24 of 37 takeoff points. The coin at x 1600 has the same pattern (26 of 37). No rightward ground jump takes either. Before, 1 of 37 took the x 850 coin, by jumping over the spike onto the platform. From the first platform it needs a takeoff within the last 4 px (script only, same as before).
- **Verified:** a bot using real keys (1280x720) and emulated touch (844x390) won from the normal start with no hits and no page errors, enemies included. Looked at the screenshots at the spike, not the end screen. Typecheck, lint (no warnings), tests (239) and build pass. No unit test added, as this is level data.
- **Not verified:** other frame rates in a browser, real phones. The win was not followed by a loss or restart, as no code changed.
- **Next runner:** walking off a platform without jumping lands on the first and third spikes, so a bot must also jump near the platform's edge (50 to 105 px before the spike). For new levels, leave at least 75 px clear between a platform's end (plus the player's 20 px half width) and the spike, and 50 px plus 20 px between the spike and the next platform.

### Leg 2: crisp sprites
- **Changed:** `canvas.ts` turns smoothing off after every resize, and throws a clear error if the canvas element is missing or not a canvas, or if there is no 2D context. `renderer.ts` turns smoothing on for the background and joystick only, inside `save`/`restore`. New `canvas.test.ts` (5 tests). Removed both "To Fix" items from `spec.md` and noted the smoothing rule there.
- **Decisions:** the background and joystick stay smoothed because, with smoothing off everywhere, roof lines and road markings became stepped and the joystick's edge jagged. Text and shapes are not affected by this setting. No CSS `image-rendering: pixelated`: it would make text and background jagged on phones.
- **Verified:** compared screenshots before, with smoothing off everywhere, and after, at 1280x720 and emulated touch at 844x390 and 390x844 (3x density), at the first spike. The background and joystick look as before; player and spikes are crisp. The setting stays off after a resize or rotation. Looked at the player facing left, a shot and GAME OVER on desktop, and GAME OVER on touch. Both error messages appear in the browser. No page errors. Removing any of the smoothing or error lines makes a test fail. Typecheck, lint (no warnings), tests (244) and build pass.
- **Not verified:** the boss's sprite and the win screen up close, other browsers, real phones.
- **Next runner:** any code that sets the canvas size resets the whole context, so set smoothing (and any scale) again right after, in `resizeCanvas`. Scale the view by whole numbers if possible: other factors give uneven sprite pixels. After rotating from 390x844 to 844x390 the player is off the bottom of the screen, which is your leg.

### Leg 3: resize and rotation
- **Design:** world y is now relative to the ground (0 on the ground, negative up), so `WORLD.groundY` is gone and a resize touches no entity. `rendering/view.ts` computes a `View` from the window size: CSS size, `zoom`, visible `worldWidth` and `groundY` for drawing. `createCanvas` updates that one object in place on resize. The renderer draws the level inside one scale and translate, and all else in CSS pixels. `GameContext` holds `view` in place of `canvas`. The simulation takes only `view.worldWidth`, for the camera and for removing far shots.
- **Changed for players:** rotation and resizing keep everything in place. In windows under 510 px high the level is drawn smaller (0.63 at 568x320, 0.76 at 844x390), so a jump from the highest platform stays on screen, health bar included; these screens also show more of the level sideways. The canvas uses the full pixel density. The touch controls are drawn under the level.
- **Decisions:** zoom instead of a smaller ground offset, which would put the player behind the controls. Controls go under the level because at 568x320 the zoomed level starts behind the joystick and hid the player. HUD, controls and overlay are not zoomed, so they stay easy to tap. No cap on pixel density. Zoom is not a whole number; sprites looked fine at 3x density. Dropped the vertical limits on shots, which only fly sideways; the old one would have removed shots fired from high jumps.
- **Tests:** 251 (12 more than the baseline of 239). New `view.test.ts` checks that a jump from the highest platform of every level file fits on screen; other new tests cover pixel density, drawing after a rotation and touch areas after a resize. Ten deliberate breaks each made a test fail.
- **Verified in the browser:** started at 568x320 and 390x844 (touch, 3x) and 1280x720, and rotated on the ground, near the top of a jump, on a platform, while running, after a loss and during a slowed restart. The player's height followed the normal jump and landing each time, with no fall through a platform. RESTART worked after a rotation, and a tap below it did nothing. A joystick held through a rotation kept working, and FIRE worked at its new place. Bots won with full health at the end on desktop, at 568x320, and while rotating 11 times during play. No page errors. Looked at the screenshots. Typecheck, lint (no warnings), tests and build pass.
- **Not verified:** real phones, other browsers, high-density speed on a real phone (headless Chromium kept 60 fps at 568x320, 3x), moving between monitors of different density, vertical patrols in a browser (no level uses them), and sprites on a short window at 1x density up close.
- **Next runner (leg 4):** no y position needs resolving any more. `spawnLevel` passes `entity.y` straight on; only `createSpike` and `createPickup` turn "resting on the floor" into a sprite centre. `view.test.ts` shows how to load every level file with `import.meta.glob`, without Node types. **Leg 6:** lay screens out from `view.width` and `view.height` (CSS pixels), never `canvas.width`. **Leg 7:** a platform top above y -97 may fail the view test; raise `VIEW.minWorldHeight` if so.

### Leg 4: level parser
- **Changed:** new `level/level-parser.ts` with `parseLevel`, which builds `LevelData` field by field; `validateLevel` is gone. `loadLevel` puts the file name in front of the error and also reports a missing file or one that is not JSON. Example: `Invalid level /levels/level-1.json: entities[15].patrol.speed must be a finite number above 0, got "fast"`. `createWalker` adds `flying` for `up` and `down`. Updated `spec.md` (removed two "To Fix" items) and `level-design-research.md`.
- **Decisions:** every field is required. World width, sizes, health, damage, pickup values, patrol range and speed must be above 0: a negative speed walks away for ever, and negative damage heals. `frameCount` must be whole. Unknown extra fields are dropped without an error. Positions only have to be finite: outside the level or inside a platform is not caught, nor is a level without a boss.
- **`spawnLevel`** no longer checks for unknown types, as the parser does; those tests moved to `level-parser.test.ts`. An entity type it does not handle is now a compile error.
- **Without the tag**, a vertical walker climbed slower than it came down, and one slower than 0.5 could not climb at all, as the AI resets its speed every tick.
- **Tests:** 369. Every file in `public/levels` is parsed; each field is tried missing and with a wrong type. Five deliberate breaks (four in the parser, one removing the tag) each made a test fail.
- **Verified in the browser** (desktop, 1280x720): a bot won level 1 with full health, and Enter restarted it. A wrong field, a 404 and a non-JSON file each gave the readable error. A walker at speed 0.4 and range 20 patrolled between 20 above and 20 below its start; without the tag it sank. No page errors in the valid levels. Typecheck, lint (no warnings), tests and build pass.
- **Not verified:** touch, as no input or drawing code changed.
- **Next runner:** `loadLevel` returns plain data and `spawnLevel` never changes it, so one `LevelData` can be spawned again. **Leg 8:** add a new pickup kind in `level-schema.ts` and in the parser's `oneOf` list; the compiler does not notice if only the parser is missing it, but parsing the level file does.

### Leg 5: `World` class
- **Design:** `ecs/world.ts` holds `World`: `width`, typed `stores`, `projectilePool`, `createEntity`, `destroyEntity` and `query`. `ecs/stores.ts`, `ecs/query.ts`, `WORLD` and `setWorld` are gone. Systems and spawn helpers take a `World` first. `spawnLevel` builds and returns a new one. `GameState.world` is the current World; `restartGame(state, buildWorld)` puts the new World and a fresh state in place in one step, once the level is built. Input handlers read `state.world` on every event.
- **Changed for players:** during a slow restart the old level and its overlay stay on screen, also after a resize. After a failed one the old level is still there, not an empty one, and restarting again works.
- **Decisions:** while restarting, the old level is drawn but stands still, as before; only the camera is kept in range. New `state.outcome` holds "won" or "lost" until the restart is done, so the overlay stays up in the "restarting" phase. `camera.worldWidth` is gone, as `world.width` replaces it. On the dev server only, `main.ts` sets `window.__game` to the `GameState`; the playtest skill uses it.
- **Tests:** 376 (369 before). No assertion was dropped. Eight names changed: four `entitiesWith` tests are now `World.query` in `world.test.ts`, the level width test and three restart tests were reworded and check more. The other seven are new: `World` itself, drawing and the camera while restarting, and input after a swap. Five deliberate breaks each made a test fail.
- **Verified against the last commit:** the same scripted bot, stepped frame by frame on a fixed clock at 1280x720, gave identical stores in all 3,754 frames and identical canvas pixels in all 187 sampled frames, through loss, win, loss and win with restarts between.
- **Verified with real keys (1280x720) and emulated touch (844x390):** loss, failed restart, retry, win, slow restart with a resize (touch: a rotation) and a second restart press during it, moving and firing after the swap, another loss and restart. No page errors except the logged forced failure. Looked at the screenshots. The production bundle has no `__game` and starts without errors. Typecheck, lint (no warnings), tests and build pass.
- **Not verified:** a restart that fails because of the network (the image decoding was made to fail or wait), real phones, other browsers.
- **Next runner (leg 6):** a new phase must be handled in `game-loop.ts`: only "restarting" skips `update` today. Keep timers in the World or `GameState`, so a restart clears them. **Leg 7:** `restartGame` resets the score through `createGameState`, so carrying it over needs a change there; `buildWorld` can build any level. `outcome` is cleared only when the new World is ready.

### Leg 6: start screen, pause, controls
- **Design:** two new phases, "start" and "paused". `currentScreen(state, isTouchDevice)` in `rendering/overlay.ts` returns the text screen to show (title, lines, hint, touch button) or null, and `overlayLayout` places any such screen. `createScreenActions` in the new `screen-actions.ts` has `advance()` (start, resume or restart, by phase) and `pause()`, with the sound for each; keys, taps and the new `input/auto-pause.ts` all call these. The loop runs `update` only while playing and after the end.
- **Keys:**

  | Screen | Enter | Space | P, Escape | M |
  |---|---|---|---|---|
  | start | start | start | nothing | mute |
  | playing | nothing | fire | pause | mute |
  | paused | resume | nothing | resume | mute |
  | won, lost | restart | nothing | nothing | mute |

- **Decisions:** Space does nothing on the pause and end screens, as players hammer it to fire. A key held while a screen is up does nothing in play until pressed again; a held joystick must be lifted. Coming back to the page never resumes. A restart that finishes while the player is away ends paused. Music starts with the game, not on the start screen. After a restart there is no start screen. The end screens use the same layout, so their score is smaller (18 px, was 24 px bold) and sits slightly differently. The pause button is drawn on the canvas like FIRE, left of the sound button, which now has a fixed width of 88 px (`PAUSE_BUTTON` depends on it).
- **Canvas:** no margin, border, rounded corners or shadow; it fills the window exactly at every size tried.
- **Tests:** 485 (376 before). `isRestartKey` became `isAdvanceKey`; its assertions moved. Eleven deliberate breaks each made a test fail.
- **Verified in the browser:** desktop keys and emulated touch: start, pause in mid-air with keys or joystick held, every way to pause and resume, loss, win by a bot, restart, leaving during a slow restart, first gesture unlocking the sound, no shot or jump from the starting key or tap, and resizing on each screen. Real tab switch and real loss of window focus in headed Chromium. Looked at every screen at 1280x720, 320x568 and 568x320, desktop and touch; that showed button labels drawn in the button's own green, now fixed and tested. No page errors.
- **Not verified:** real phones, Safari, Firefox, and how it sounds. Leaving during a restart used a faked `document.hasFocus`.
- **Next runner (leg 7):** for a new screen, add a phase, return a `Screen` from `currentScreen` and add a case to `advance()`. TypeScript does not notice a missing case in either. `overlay.test.ts` checks that screens fit: add the new ones to `SCREENS`. Four lines of text with a button still fit at 568x320, five do not. A load failure happens before `GameState` exists today, so `main.ts` must create the canvas, audio and input first. After any slow load, pause if the player has left, as `restart()` does.

### Leg 7: levels
- **Progression:** `LEVELS` in `config.ts` lists the files. `GameState` has `level`, `entryScore` and `loadFailed`. `restartGame` became `enterNextLevel(state, buildLevel)`: a loss repeats the level with its entry score, a win goes on with the score, the last win goes to level 1 with 0. The new World is fully built before the switch. Phase "restarting" is now "loading". Files are fetched once and kept.
- **Load failures:** a failed next level or restart returns to the end screen with a message; pressing the button again retries. If the first load fails, `main.ts` shows a plain HTML screen (`#loadError` in `index.html`) with TRY AGAIN, which reloads the page.
- **Small fixes:** buttons and the pause button are drawn on every device and work with a mouse (`input/screen-buttons.ts`, shared with touch). Touch screens also name the keys. The player only blinks while the level runs. A long score is squeezed before it reaches the pause button.
- **Level 1:** the second spike moved from x 1450 to x 1405. Takeoff zone at a steady 60 fps, ground / platform: 31 / 34 px (was 29.5 / 0). In the browser, 3 px apart: 10/22 and 11/19.
- **Level 2** (4500 wide, level 1 is 3200): two steps up; a spike bed crossed on four platforms with floating walkers in two of the gaps; two crossing walkers on open ground; two walled pits, with a walker in the first and a walker and a spike in the second; a second spike bed under a long patrolled bridge; a boss (16 health) on a pedestal, shot from the last platform while a floating guard gets in the way. Shots from the ground pass under the boss.
- **Measured, level 2** (enemies removed; browser counts are takeoffs 3 px apart from the last 55 px, or 109 to 46 px before the pit spike):

  | Jump | Browser | Zone at 60 fps |
  |---|---|---|
  | step 1, step 2 | 19/19, 19/19 | 120 px, 100 px |
  | gaps from x 650, 880, 1100, 1360 | 19/19, 19/19, 18/19, 19/19 | 69, 86, 53, 62 px |
  | pit walls | 19/19 (first and third) | 101 px each |
  | pit spike | 10/22 | 29.5 px |
  | gaps from x 3190, 3710 | 19/19, 19/19 | 79, 62 px |

  At 30 and 144 fps and with 10% jitter, no zone fell below 50 px, except the pit spike (26.5). From anywhere on the ground in a gap, the player can jump back up, so a fall costs health but never traps. With its walker alive, a gap is clear for 47%, 60% and 61% of the time (periods 4.5, 3.3 and 4.5 s), and the walkers can be shot.
- **Decisions:** the first-load failure uses HTML because nothing else exists yet and a reload retries everything; this leaves the audio order alone. The touch screens name the keys on phones too, rather than guess who has a keyboard; "push up to jump" became "move, jump" to keep three lines, as four hide the button in very short windows. Platforms stay at or below y -97, so no zoom change.
- **Tests:** 545 (485 before). The assertions of the renamed function stayed, except that a win now leads to level 2 with its score, and a failed load also sets `loadFailed`. Thirteen deliberate breaks each made a test fail.
- **Verified in the browser** at 1280x720 (keys, mouse on the buttons) and touch at 844x390, 390x844 and 568x320: start, pause and resume by button, win level 1, level 2 failing twice, a slow load with a second press, score kept and health full, loss in level 2 back to the entry score, win level 2, play again from 0. Level 2 takes a bot about 26 s, level 1 about 16 s. First-load failure and retry with a bad level file and a bad image, by key and tap. Production build starts. Looked at screenshots along the whole of level 2 at three sizes and at every end screen, and at 320x568 with a score of 9999.
- **Last eight bot runs of level 2:** all won; three took one or two hits, each from dropping off a pit wall onto a walker that was close. A player can wait on the wall.
- **Not verified:** real phones, other browsers, a real touchscreen laptop, and how hard level 2 feels to a person. A bot that wins says the level is possible, not that it is fun. The blink fix and the audio were not checked in the browser this time.
- **Next runner (leg 8):** new timers belong in the World, so a level change clears them. Level 2's gaps are 100 to 120 px: at boosted speed check that a jump does not overshoot the next platform (120 to 180 wide) into the spikes. The playtest skill explains how to go straight to level 2 and what the bot needs there. A touch bot must allow 20 px at platform edges, or slow polling misses the jump. Fairness rules for new levels are in `level-design-research.md`.


### Leg 8: power-ups
- **Changed for players:** `speed` (run 1.4 times as fast, blue lines behind the player, run animation) and `damage` (shots take 2 health and glow orange). Both show under the score as an icon and a time bar, which flashes in the last 1.5 s. Coins stay donuts; health is a red badge with a plus, speed a blue one with arrowheads, damage an orange one with a burst.
- **Design:** the `powerUps` store holds `{ remaining, duration }` per kind, and `systems/power-ups.ts` counts it down after the movement step. `value` in the level file is the time in seconds; the strength is `POWER_UPS` in `config.ts`. A shot carries its own `damage`, set when fired. Drawing is in `rendering/power-ups.ts`. The World holds the timers, so a restart or level change clears them.
- **Where:** level 1: speed at x 1500 (5 s), damage at x 2310 (10 s, before the boss). Level 2: speed at x 2750 (5 s, before the pit spike), damage at x 3350 on the bridge (12 s, for the last walkers and the boss).
- **Level 2 also changed:** the wall at x 3160 (60 wide) is now at x 3140 and 100 wide, and the walker before it patrols 110 instead of 120. A first version at 1.5 times speed threw the bots off the far side of that wall into the spikes.
- **Measured.** Takeoff zone in px, real systems at 60 fps, enemies removed. "Ending" jumps (1 ms or 0.3 s left) gave the same as boosted ones, because speed lasts until landing. Browser counts are 3 px apart.

  | Jump | Normal | Boosted | Browser normal, boosted, ending |
  |---|---|---|---|
  | L1 spikes 695, 1405, 2200, from the ground | 29.5, 31, 29.5 | 36.5, 32.5, 41.5 | 2200: 10, 13, 13 of 22 |
  | L1 the same, from the platform before | 37, 34, 32 | 101.5, 97.5, 96.5 | 2200: 11, 19, 19 of 19 |
  | L2 pit spike | 29.5 | 80.5 | 9, 17, 17 of 22 |
  | L2 wall 3140 | 63.5 | 64.5 | 19 of 19 each |
  | L2 gap from 3190 | 79 | 135 | 19 of 19 each |
  | L2 gap from 3710 | 62 | 119.5 | 19 of 19 each |

  From at least 27 px of takeoffs a spike is cleared at either speed. At 30 and 144 fps and with 10% jitter the smallest boosted zone was 29.5 px. If the player keeps holding right, the worst boosted landing leaves 12 frames on wall 3140, 77 on the bridge and 21 on the last platform. Other level 2 gaps are also wider when boosted.
- **Decisions:** speed at 1.4, not 1.5, for more room on landing. It is not in level 2's open ground (x 1710), where a boosted player can overrun the walls into a walker or the pit spike. New sound `power-up.wav` from the generator, as it took five lines and left the other files identical. A shorter pickup taken during a longer one would shorten it; no level has two of a kind. Power-ups are hidden on the end screens, whose title comes close.
- **Tests:** 585 (545 before). The shot fixtures gained `damage: 1`; no assertion changed. Eleven deliberate breaks each made a test fail.
- **Verified in the browser:** with the final layout bots won both levels with the power-ups at 1280x720 (keys) and touch at 844x390, 568x320 and 320x568, and without them at 1280x720 and 568x320, with at most two hits per level. With both, the bots finish level 1 about 3 to 4 s sooner. The timers stand still while paused and are gone in the next level; taking a pickup plays the new sound. Looked at every pickup, effect, the pause and the end screen at 1280x720, 320x568 and 568x320. No page errors.
- **Not verified:** how the new sound sounds, real phones, other browsers, whether the boost feels good to a person, and boosted browser counts for the spikes at 695 and 1405 (script only).
- **Next runner (leg 9):** the space under the score, from y 46 to 70 and x 16 to 160, is taken during play. **Leg 10:** the health badge and the power-ups are drawn by kind, not from a sprite, so only coins are in the `sprite` store.

### Leg 9: high score
- **Changed for players:** the start screen shows "Best: 100" top left, in place of "Score: 0". The end screens say "Score: 50. Best: 100", or "New best score: 120!" when it is beaten.
- **Design:** `best-score.ts` reads and writes `localStorage` key `fefc-best-score`. `state.best` holds `{ score, toBeat, beaten }`: `toBeat` is the best score when the run began. The game loop calls `recordScore` once, after `endGame`; `enterNextLevel` keeps `best`, and begins a new run whenever level 1 is next.
- **Decisions:**
  - Every level end counts, also a loss. Coins are finite and a loss goes back to the entry score, so repeating a level cannot push the score up. Leaving in mid-level saves nothing.
  - A record needs a best score from before this run, and must be strictly higher than the best so far. So a first run, a score of 0 and an equal score claim nothing. A second record in one run is announced only if it is higher still. After a loss at 90, winning the retry with 80 is no record.
  - Only one to six digits without a leading zero are accepted from storage; the rest counts as none. With storage blocked, the best score lasts until the page closes. A higher score saved meanwhile by another tab is kept.
  - No screen got an extra line: the start screen's fourth line would push its button off very short phone windows. The best score there is drawn on top of the dimming.
- **Tests:** 617 (585 before). No assertion changed. Thirteen deliberate breaks each made a test fail.
- **Verified in the browser:** bots won both levels in one first run at 1280x720 (keys) and 568x320 (touch): 30, then 110, no record claimed, and 110 was there after a reload. With scores set by script and a real boss kill or spike death, at 1280x720, and 320x568 and 568x320 with and without touch: first visit, 0, record, equal score, failed load with and without a record, loss back to the entry score, reload. Looked at all but the 0 screen, up to 123456: everything fits. Seven kinds of junk, storage that throws on every access, and storage that only refuses writes: the game plays, with no page errors.
- **Not verified:** real phones, other browsers, private browsing, two real tabs (unit test only), and the production build beyond building it.
- **Next runner (leg 10):** the bots end with 110 of 130 points, so set `localStorage` or `__game.score` to see a record. A coin with a fractional `value` would give a best score that is not read back; all are 10 today. Clear `fefc-best-score` for a first visit; a new Playwright context has none.

### Leg 10: review
- **Found and fixed**, both older than this branch:
  - Touching the joystick off its centre did nothing until the finger slid. It now steers from the first touch (`touch.ts`).
  - The player faced left at every level start, so a shot before the first step flew off the left edge. It now faces right (`createGameState`).
- **Tests:** 619 (617 before). Both new tests fail without the fixes. The firing test in `game-loop.test.ts` relied on the old default, so it now sets `facingRight` to false itself; its assertions are unchanged.
- **Production build in a browser**, 1280x720 keys and 390x844 touch: start, pause, level 1, level 2, final win and play again. The minified state was reached by wrapping `Object.assign` in `addInitScript` and pausing once. The dev server gave the same at 1280x720 (before the fixes), 568x320 (before) and 844x390 (after).
- **Where legs meet, all as described in the log:** power-ups through a mid-air pause, death, restart and level change; a record kept over two failed loads, a retry, a level 2 loss and a new run; a slow load with P, Enter, Space, a rotation and lost focus; keys and the joystick held through pause, win, loss and load; one level track at a time, none after a failed load, silent while paused also after M or a tab change.
- **Random play:** four 80 s runs with random keys, clicks, resizes, blurs and failing image loads, checking music, positions, held input and best score. No game fault. Two runs each logged one "no music" sample at a boss kill, which I put down to the script reading phase and sound in two steps.
- **Getting stuck:** a search with the real movement code, ignoring enemies and damage, tried left, right and jump from every reachable spot in both levels at both speeds. From each one the player can still reach the boss. A bot that also stopped and turned back at random won level 2 on desktop and portrait touch.
- **Docs:** `spec.md` updated for both fixes. Found nothing wrong in `audio.md`, `level-design-research.md` or the playtest skill.
- **Not verified:** real phones, Safari, Firefox, how it sounds, how hard it feels to a person. Focus and tab changes were faked here.

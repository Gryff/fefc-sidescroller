# Relay baton: ECS cleanup

Follow-up to PR 29 (`progress.md` is that PR's log). One agent holds this at a time. Read it all before starting; update it before handing back.

## Goal
Move behaviour that PR 29 put in result flags, `GameState` and the game loop into components and small systems. Players should notice no difference, except where a leg says so.

## Rules
- Stay inside your leg. Log other finds under "Open issues" instead of fixing them.
- Do not commit, push, switch branches or touch git history. The lead agent reviews and commits. Do not start subagents.
- Before handing back, all of these pass with no new lint warnings (baseline: 211 tests, one warning in `projectile.ts`). They are independent, so run them at the same time:
  `npm run typecheck & npm run lint & npm test & npx vite build --outDir "$(mktemp -d)" & wait` (read each result; `wait` hides exit codes)
- Never weaken or delete a test to get green. When an API goes away, move its behavioural assertions to the replacement. Prove that new tests can fail.
- No new dependencies. Match the existing style; prefer the simplest thing. No event bus, no `World` class.
- Update docs that describe current behaviour (`spec.md`, `audio.md`, `level-design-research.md`) if your change makes them wrong. `meta/plans/*` and `progress.md` are history: leave them.
- Keep any script you write to about a minute. Stop only processes you started, by PID. Scratch files stay out of the repo.
- Report honestly: say what you did not verify.
- Append a short leg entry: what changed, decisions and why, how verified, advice for the next runner.

## Legs

| # | Task | Status |
|---|---|---|
| 1 | Boss uses the shared sprite animation | done, awaiting lead review |
| 2 | Phase rules and movement step | done, awaiting lead review |
| 3 | Typed events, and firing as an input intent | done, awaiting lead review |
| 4 | `airborne` component | done, awaiting lead review |
| 5 | Independent review and real-browser playtest | done, awaiting lead review |

### Leg 1: boss animation
Build the boss with `createAnimatedSprite` and a one-row looping animation whose `frameCount` comes from the level data (500 ms per frame, as now). Delete `systems/boss-animation.ts`, `BossAnimState`, `GameState.boss` and `BOSS.animInterval`. Keep `bossTag`: it drives the win condition. Keep tests that the boss animates, that walkers are unaffected by it, and add one for a boss with more than 2 frames.

### Leg 2: phase rules and movement step
- Move `isGameOver` and `resolveOutcome` (pure) out of `game-state.ts` into `src/game-phase.ts`, importing nothing but types. Renderer and input import from there. No re-exports.
- Gate only `applyJoystickInput` on `playing`; let `updatePlayerInput` always run. With `input` cleared by `endGame`, it zeroes `velocity.x` and `isMoving` itself, so `endGame` stops doing that by hand. Test the result through the real loop: a player who was running stops after a win and after a loss.
- Avoid the mid-tick phase change deciding later steps by accident: make it clear in `update()` which steps run in which phase.
- Export one movement step (physics, platforms, world ground, landing, in order) that both `game-loop.ts` and `landing.test.ts` use, so the test no longer copies the system order.

### Leg 3: events and firing
- `updateHealthDamage` and `updatePickups` return typed events (discriminated union in one file), not booleans. Suggested: `{ type: "hit"; target: "player" | "boss" | "walker"; died: boolean }` and `{ type: "pickup"; kind: PickupKind; value: number }`. Movement's jump and land join them if it stays simple. Score and outcome derive from events.
- One pure function maps an event to a sound name; the loop has one place that plays them. Systems still import no audio.
- Keep: a boss kill beats a player death on the same tick; one hurt sound per hit; `playerHit` never during i-frames; an unusable health pickup is silent.
- Firing becomes an intent: input handlers only set `input[player].fire = true`. A system run during the tick consumes it, sets `isAttacking`/`attackTimer`, spawns the projectile and returns a `shot` event only if one was spawned. `onFire` disappears from the handlers and `main.ts`. A quick tap between two ticks must still fire; `endGame` and restart must drop a pending shot.
- `spawnProjectile` pops the pool before it checks that the image is loaded, which loses the id. Check first.

### Leg 4: `airborne` component
Replace `PlayerState.airMs` with a component store, `airborne[id] = { ms }`, present only while the entity is off the ground. Register it in `allStores`. Landing detection keeps the 100 ms minimum and stays silent after spawn and zero-delta ticks. Do not move the rest of `PlayerState`.

### Leg 5: review
Fresh eyes on the whole diff against `origin/main`, then a real browser playtest (`.claude/skills/playtest/SKILL.md`): win, loss and restart, desktop and touch, including sounds played and the boss animating. Fix what you find, small and in scope.

## Not in this relay
- Building the new level before dropping the old one on restart. It needs the `World` class planned in `spec.md`.

## Open issues
- A turn and a shot pressed between the same two ticks fire in the old direction, because the shot uses the facing of the last tick. It was so before leg 3, which kept it. Moving `updateFiring` after `updatePlayerInput` would change it.
- `.claude/skills/playtest/SKILL.md` is wrong about lifting one of two fingers. In the installed Chromium, `touchMove` with only the finger that stays sends no `touchend`, so a second tap on FIRE does nothing. `touchEnd` with only the lifted finger works; `touchEnd` with an empty list lifts them all.

## Leg log

### Leg 1: boss animation
- **Changed:** `createBoss` builds its sprite with `createAnimatedSprite`: one looping row named `idle`, `frameCount` from the level. Deleted `systems/boss-animation.ts`, `BossAnimState`, `GameState.boss` and their use in the loop. Updated two lines in `level-design-research.md` that described the old system.
- **Decisions:** `BOSS.animInterval` became `BOSS.frameDuration` (still 500), to keep tuning values in `config.ts` and match `AnimationDef`.
- **Tests:** `boss-animation.test.ts` now runs `createBoss` and `createWalker` through the real `createAnimatedSprite` and `updateSpriteAnimation`; only `Image` is stubbed. Walkers animate in the same system, so "unaffected" now means they keep their own 100 ms pace, with the boss alive or destroyed. Added a 4-frame boss. Removed the two `state.boss` lines from `game-state.test.ts`, as the field is gone.
- **Verified:** typecheck, lint, tests and build pass (213 tests, only the baseline lint warning). Each boss test failed under at least one temporary mutation (fixed `frameCount`, no loop, 600 ms, wrong walker animation). Not checked in a browser.
- **Next runner:** the `Image` stub in `boss-animation.test.ts` is a simple way to test real entity creation. `game-loop.test.ts` spawns entities by hand without sprites, so it does not cover animation.

### Leg 2: phase rules and movement step
- **Changed:** new `src/game-phase.ts` (`isGameOver`, `resolveOutcome`). New `src/systems/movement.ts`: `updateMovement(player, delta)` runs physics, platforms, world ground and landing, and returns `{ playerJumped, playerLanded }`. The loop and `landing.test.ts` both use it. Only `applyJoystickInput` is gated on `playing`; `endGame` just sets the phase, clears `input` and starts the death animation. Corrected one line in `audio.md`.
- **Decisions:** `update()` keeps the outcome and calls `endGame` and `playMusic` as its last step, so the phase is constant for all other steps. It has to come after `updatePlayerAnimation`, which would otherwise replace the death animation. `TARGET_FRAME_MS` moved to `movement.ts`, its only user.
- **Tiny timing changes:** a player who was running on the ending tick shows the walk animation for that one frame and stops on the next tick. The death animation starts one tick later, from frame 0.
- **Tests:** `resolveOutcome` cases moved to `game-phase.test.ts`. The `isMoving` and `velocity.x` assertions moved from the `endGame` tests to `game-loop.test.ts`, which now checks after both a win and a loss: a runner stops, a held joystick is ignored, a player in mid-air falls, and the right animation stays.
- **Verified:** typecheck, lint, tests and build pass (221 tests, only the baseline lint warning). Six temporary mutations each failed at least one test: input gated, joystick ungated, input not cleared, animation overriding death, no movement after the end, wrong movement order. Not checked in a browser.
- **Next runner:** `outcome` is set in the `if (playing)` block and applied at the end of `update()`; derive it from events there. The firing step belongs next to `updatePlayerInput`. `endGame` and restart replace or drop the whole `input` object, so a pending `fire` goes with it if the cleared object sets `fire: false`. In `game-loop.test.ts`, `gameCtx` can now be changed per test.

### Leg 3: events and firing
- **Changed:** new `src/game-events.ts` (`GameEvent` union and `soundFor`) and `src/systems/firing.ts` (`updateFiring`). `updateHealthDamage`, `updatePickups`, `updateMovement` and `updateFiring` return `GameEvent[]`. The loop collects them and, near the end of `update()`, adds the score, plays the sounds and derives the outcome. `Input` has a `fire` field, which the handlers set; `onFire` is gone. `spawnProjectile` checks the image before the pool and returns whether it spawned, which also removed the baseline lint warning. Updated `audio.md`; removed the fixed `spawnProjectile` item from `spec.md`.
- **Decisions:** `updateFiring` runs before `updatePlayerInput`, so a shot starts from the same position and facing as before and still moves on its first tick. Sounds go through a `Set`, so each plays at most once per tick, as the flags did. `updatePhysics` and `updateLanding` still return flags; `updateMovement` turns them into events.
- **Small behaviour changes:** a shot and its sound start on the next tick, not in the key handler. Several presses between two ticks give one shot, not several on the same spot; this needs a frame rate below the key repeat rate, or a key and a touch together. The first shot, which also unlocks audio, may now be heard. If a walker and the boss are hit on one tick, or a coin and a health pickup taken, those two sounds start in entity order, at the same moment.
- **Tests:** the flag assertions became event assertions. New: two projectiles on one enemy, sound order and score within a tick, taps, key repeats, and presses around the end and a restart, through the real keyboard handlers and loop.
- **Verified:** typecheck, lint (no warnings), tests (238) and build pass. 14 temporary mutations each failed at least one test. Not checked in a browser.
- **Next runner:** `updateLanding` still returns a boolean and `updateMovement` makes the `land` event, so replacing `airMs` should not touch events. For leg 5: in the browser, check holding Space, tapping the fire button, and the first shot after loading.

### Leg 4: `airborne` component
- **Changed:** `PlayerState.airMs` is now the store `airborne[id] = { ms }`, registered in `allStores`. `updateLanding` adds it when the player leaves the ground and deletes it on landing. `updateLanding` and `updateMovement` take only `delta`. Updated `audio.md`.
- **Decisions:** only the player is tracked, as nothing else needs landing detection; the type's comment says so. On a platform, a tick with a zero delta still clears `grounded`, so `airborne` is then present with `ms: 0` until the next tick. That stays silent, as before.
- **Tests:** the `airMs` assertions moved to `airborne`. New: a reset in mid-air clears it.
- **Verified:** typecheck, lint (no warnings), tests (239) and build pass. Four temporary mutations each failed at least two tests: store not registered, component not deleted, no 100 ms minimum, time not added up. No intended behaviour change. Not checked in a browser.
- **Next runner:** in the browser, check one landing sound per jump on the floor and on a platform, and none after a restart that follows dying in mid-air.

### Leg 5: review and playtest
- **Changed:** nothing in `src`, as the review and the playtest found no bug to fix. Added the playtest skill error to Open issues.
- **Review:** read the source diff against `origin/main` and searched the code and docs for names of removed APIs: no stale references. The behaviour changes found are the ones legs 2 and 3 list.
- **Playtest:** seven scenarios on desktop (1280x720) and emulated touch (844x390), run on this branch and on a copy of `origin/main` for comparison. They cover win, loss, restart, restart in mid-air, jumps on floor and platform, firing, boss animation, and winning while running. Sounds, outcomes and stop positions match `origin/main`, apart from small input-timing differences. No console errors.
- **Seen in the browser:** as leg 2 says, `velocity.x` is still 3 on the frame where the overlay appears, and 0 on the next. The player does not move in that frame.
- **Tests:** seven temporary mutations, made in a copy, each failed at least one test. Typecheck, lint (no warnings), tests (239) and build pass.
- **Not checked:** how it sounds, real phones, Safari, frame rates other than 60 fps, the production build in a browser, and two presses between the same two ticks in the browser (unit logic only).

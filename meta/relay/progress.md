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
- No new runtime dependencies. Match the existing code style; keep it simple.
- Report honestly: say what you did not verify.
- Append a leg entry: what changed, decisions and why, how it was verified, advice for the next runner.

## Legs
| # | Task | Status |
|---|---|---|
| 1 | Boss animation fix | done |
| 2 | Plan win/lose/restart | done |
| 3 | Implement win/lose/restart | running |
| 4 | Review and improve leg 3, in a real browser | todo |
| 5 | Critique and refine audio plan | todo |
| 6 | Implement audio | todo |
| 7 | Review and improve leg 6, in a real browser | todo |
| 8 | Docs sync | todo |

## Open issues
- Touch hit areas for the joystick and fire button are 23 px off vertically: `touch.ts` treats `clientY` as canvas y, but the canvas has a 20 px top margin and 3 px border. The bottom 23 px or more of the canvas is also off-screen. (Leg 2, measured in Chromium.)
- `WORLD.groundY` is fixed at page load, so the level sits at the wrong height after a resize or rotation. Already listed in `spec.md`; restart does not change it.
- A health pickup collected on the tick the player dies would refill the bar behind "GAME OVER". Not reachable in level 1: its only health pickup is out of reach of anything harmful.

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

# Win / lose / restart

**Status: implemented.** The audio work (`audio.md`) later added sound calls to `game-loop.ts` and `main.ts`, and more result fields to `updateHealthDamage`; the code below leaves them out.

Killing the boss wins, player health reaching 0 loses. Both show an on-canvas overlay with the outcome, score and how to restart. Restart works by keyboard and touch, any number of times, without a reload. Menus and pause are out of scope.

## Shape

```ts
// types.ts: replaces GameState.gameRunning
export type GameOutcome = "won" | "lost";
export type GamePhase = "playing" | GameOutcome | "restarting";
```

```
playing --boss killed--> won  --+
   |                            +--Enter / tap button--> restarting --level respawned--> playing
   +--health reaches 0--> lost -+
```

## Decisions

### 1. What runs in each phase
One rAF loop runs for the life of the page. It no longer stops on death.

| Step | playing | won / lost | restarting |
|---|---|---|---|
| Joystick and player input | yes | no | no |
| Enemy AI, physics, platforms, ground, projectile movement | yes | yes | no |
| Invulnerability countdown | yes | yes | no |
| Collision, damage, pickups, outcome check | yes | **no** | no |
| Player animation selection | yes | won only | no |
| Boss and sprite animation, camera | yes | yes | no |
| Render | yes | yes, plus overlay | **no** |

- **The world keeps moving after the end.** If physics froze, a player killed mid-jump would play the death animation in the air.
- **No collision or damage after the end** means health, score and outcome cannot change, so a projectile in flight cannot turn a loss into a win.
- **Invulnerability must keep counting down.** The renderer hides the sprite on alternate blink intervals, so a player who wins during i-frames could otherwise stay invisible.
- **On a loss, skip `updatePlayerAnimation`**, or it replaces `death` on the next tick. `updateSpriteAnimation` already holds the last frame of a non-looping animation. All four player layers have the row: checked by compositing them.
- **Camera keeps running**, so it re-clamps if the window is resized.

`endGame` clears the player's `input` and `velocity.x`. Without it, a held jump key makes the dead player jump (`updatePhysics` reads `input.up`) and a moving player slides forever.

### 2. Detecting the outcome
- `updateHealthDamage` returns `{ playerDied, bossDied }`. Set `bossDied` when the destroyed enemy had `bossTag`, reading the tag **before** `destroyEntity` clears it.
- A win is the event "a boss was killed this tick", never "no boss exists". A boss-less level therefore cannot be an instant win; it simply has no win condition yet.
- One boss per level is assumed, as `updateBossAnimation` already does.
- **Same tick: the win takes priority.** Projectile damage is applied before contact damage, so the winning shot landed first, and losing on the killing blow would feel unfair.
- Pickups still run on the final tick, so a coin collected then counts. Set the phase after the score is updated.

### 3. Restart
`restartGame(state, respawn)`:

1. Return unless the phase is `won` or `lost`.
2. Set the phase to `restarting` **synchronously**, before any `await`.
3. `resetStores()`, which also clears the projectile pool and entity counter.
4. `await respawn()`: `spawnLevel(level)` with the already loaded level data. Spawning copies values out of the data, so it is safe to reuse.
5. `Object.assign(state, createGameState())`: new player, boss animation, camera, joystick, fire button and score, with phase `playing`.

If spawning fails, log the error and go back to the previous outcome so the player can try again.

- **Double restart:** step 2 makes a second call return at step 1. Two interleaved `spawnLevel` calls would create two players.
- **No half-built frames:** `restarting` skips update and render, so the canvas keeps its last frame (the overlay) until the level is ready. `lastTimestamp` keeps advancing, so there is no time jump.
- **No image cache needed.** `createSprite` makes new `Image` objects and awaits `decode()`, but re-spawning level 1 took 1 to 11 ms in headless Chromium against the dev server, at most one frame. The background, joystick and projectile images are never reloaded.
- **One initial state:** `createGameState()` is used at boot and on restart, so a new field cannot be forgotten. It reads `WORLD.width`, so call it after `spawnLevel`.
- **Stale references:** `Object.assign` replaces the nested objects. The input setup functions used to capture `state.player`, `state.joystick` and `state.fireButton`, and would have gone on writing to the old ones. They take `state` and read `state.x` inside each handler; do not destructure outside a handler.
- **Held keys:** the new player starts with empty `input`. A movement key held through the restart takes effect on its next key-repeat event, otherwise when pressed again. A finger held on the joystick is likewise released.

### 4. Avoiding accidental restarts
- **Keyboard: Enter or NumpadEnter only, ignoring `event.repeat`.** Neither key does anything during play. Space is fire, so it never restarts. `R` was rejected: it sits beside WASD and clashes with Ctrl/Cmd+R.
- **Touch: only a new touch inside the RESTART button.** Check `event.changedTouches`, not `event.touches`, so a finger already on the screen cannot trigger it. The joystick and fire button do the same during play.
- **No timed lockout.** The separate key and button position cover it on normal screens. Add one only if browser testing shows a problem.
- **Fire and movement do nothing outside `playing`.** Gate the handlers, not `spawnProjectile`, because they also set `isAttacking`. Leave `keyup`, `touchend` and `touchcancel` ungated so releases always register.

### 5. Listeners and loop
Listeners are registered once in `main.ts`, and `startGameLoop` is called once. `restartGame` does neither. No teardown code is needed.

### 6. Overlay, touch area and resize
A pure `overlayLayout(width, height)` returns text positions, font sizes and the button rectangle. Drawing and hit testing both call it with the current canvas size, so they cannot disagree and a resize needs no handler.

- Dim the whole canvas (black, alpha about 0.55), then draw centred text: `YOU WIN!` or `GAME OVER`, `Score: N`, and the hint. The world stays visible, including the death animation.
- Hint: `Press Enter to restart`. On touch devices: `Tap RESTART or press Enter`, plus the button, because touch laptops also have keyboards.
- Title size `min(48, width * 0.12)`. At 320 px wide, `GAME OVER` measures 232 px and the longer hint (18 px font) 234 px.
- Button 200 x 56, centred horizontally, top edge at `height / 2`, with the text above it. This clears the joystick and fire areas at 320x568 and 568x320. Overlap needs a canvas that is both narrow and short (under 456 x 368 for fire, 520 x 432 for the joystick); accepted.
- **Convert touch coordinates.** The canvas content starts 23 px below the viewport top (20 px margin, 3 px border; measured), so `clientY` is not canvas y. Use `clientX - rect.left - canvas.clientLeft` and the same for y with `rect.top` and `clientTop`. One helper, `toCanvasPoint`, does this for the button, joystick and fire areas.
- **`WORLD.groundY` stays as it is**: set once from the window height at page load. After a resize, restart rebuilds the level at the original ground height, the same as today's behaviour during play. The overlay is unaffected. Repositioning is a separate item in `spec.md`.
- **`#app` clips its overflow** (`index.html`). Otherwise, after a rotation to portrait, the old wide canvas makes mobile browsers report an inflated `innerWidth`, and the new canvas and overlay run off the screen.
- A resize clears the canvas. During `restarting` that means a blank canvas for a few milliseconds; accepted.

### 7. Audio hooks
The win and lose jingles start where the loop calls `endGame`. Restart has no sound of its own: `onRestart` in `main.ts` starts the level music again once `restartGame` has succeeded.

## Changes by file

**`src/types.ts`**: add `GameOutcome` and `GamePhase`; replace `gameRunning: boolean` with `phase: GamePhase`.

**`src/game-state.ts`** (new, no DOM)
- `createGameState(): GameState`, moved from `main.ts`
- `isGameOver(phase): phase is GameOutcome`
- `resolveOutcome({ playerDied, bossDied }): GameOutcome | null`
- `endGame(state, outcome)`: set the phase, clear player `input` and `velocity.x`, and on a loss call `setAnimation(player, "death")`
- `restartGame(state, respawn: () => Promise<void>): Promise<void>`

**`src/systems/health-damage.ts`**: also return `bossDied`.

**`src/game-loop.ts`**: gate the steps as in the table. In the loop, replace the `gameRunning` return with `if (state.phase !== "restarting") { update; render }` and always schedule the next frame. The order within a playing tick stays the same:

```ts
if (state.phase === "playing") {
  updateCollision();
  const damageResult = updateHealthDamage();
  state.score += updatePickups().scoreDelta;
  const outcome = resolveOutcome(damageResult);
  if (outcome) endGame(state, outcome);
}
if (state.phase !== "lost") updatePlayerAnimation(state.player, delta);
```

`updatePlayerInput` no longer runs after a win, so `endGame` must also set `state.player.isMoving = false`, or the player walks on the spot.

**`src/input/keyboard.ts`**: `setupKeyboardInput(state, onFire, onRestart)`. On keydown, handle restart first (`isRestartKey(code, repeat)`, exported and pure), then return unless `playing`.

**`src/input/touch.ts`**: `setupTouchInput(canvas, state, onFire, onRestart)`. On touchstart, when the game is over, test `changedTouches` against the button, call `preventDefault` on a hit, and return. Return for `restarting` too.

**`src/rendering/overlay.ts`** (new): `overlayLayout`, `isInRect(x, y, rect)`, `drawOverlay(gameCtx, outcome, score)`.

**`src/rendering/renderer.ts`**: call `drawOverlay` last, when `isGameOver(state.phase)`. The HUD and touch controls stay underneath, dimmed.

**`src/config.ts`**: an `OVERLAY` constant for colours, sizes and offsets.

**`src/main.ts`**: use `createGameState()`; define one `onRestart` that calls `restartGame(state, () => spawnLevel(level))`; pass `state`, `onFire` and `onRestart` to both setup functions.

## Tests (vitest, no DOM)

`game-state.test.ts`
- `resolveOutcome`: neither, player only, boss only, both (won)
- `createGameState` returns fresh nested objects each call
- `endGame`: clears `input`, `velocity.x` and `isMoving`; a loss selects `death` at frame 0; a win does not; no throw without a player
- `restartGame`:
  - does nothing while `playing` or `restarting`
  - from `won` and `lost`: clears the stores and projectile pool, and resets score, boss animation, camera, joystick and fire button
  - phase is `restarting` until `respawn` resolves (use a manually resolved promise)
  - two immediate calls run `respawn` once
  - three restarts in a row leave exactly one player
  - a rejected `respawn` restores the previous outcome, and a retry works

`health-damage.test.ts`
- `bossDied` is true on the killing hit, and false for a non-fatal hit, a killed walker, and a world with no boss
- Boss and player dying in one call return both flags as true

`sprite-animation.test.ts` (new): `death` stops on its last frame.

`overlay.test.ts`
- The button is inside the canvas at 320x568, 568x320, 768x1024 and 1920x1080, and at those sizes does not overlap the joystick or fire areas
- `isInRect`: inside, outside

`keyboard.test.ts`: `isRestartKey` accepts Enter and NumpadEnter; rejects repeats, Space and KeyR.

`touch.test.ts`: hit areas match the drawing, resting fingers are ignored, releasing the joystick stops the player, and nothing but the button works after the end.

The keyboard event wiring and most of the gating in `game-loop.ts` are covered by the browser checks only. `game-loop.test.ts`, added with the audio, tests the loop's sounds and outcomes.

## Browser checklist
Playwright 1.63 is installed globally with Chromium. In dev mode, a page script can `import("/src/ecs/stores.ts")` to get the live stores, for example to set boss or player health to 1.

1. Lose: overlay and score appear, the death animation plays once and holds, walkers keep moving.
2. Die mid-jump, and while holding left, right or up: the player falls, does not slide or jump.
3. Win: overlay appears; the player idles and is not stuck invisible after winning during i-frames.
4. After the end, press Space repeatedly and hold it: no projectile, no attack, no restart.
5. Hold Enter from before death: no restart. Release and press again: restarts.
6. Press Enter many times quickly: one player, full health, score 0, camera at the start, boss and pickups back.
7. Restart 5 times: speed is unchanged, and one Space press fires one projectile.
8. No blank or half-built frame on restart, including with network throttling.
9. Touch at 320x568 and 568x320: the whole visible button works, tapping elsewhere does not, FIRE does nothing, and joystick and fire work after restart.
10. Resize and rotate with the overlay up: it stays centred, the button still works, and restart succeeds.
11. No console errors.

## Not included
Menus, pause, high scores, restart by mouse click, boss death animation, and repositioning the level on resize.

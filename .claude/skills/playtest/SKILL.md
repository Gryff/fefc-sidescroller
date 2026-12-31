---
name: playtest
description: Play the sidescroller in a real browser with Playwright to check that gameplay works. Use when asked to run, play or playtest the game, to check a gameplay, level, input or touch change in the browser, or to measure whether a jump or level layout is fair.
---

# Playtest the game

Play with real key and touch events, on desktop and touch, through both levels, a loss and a restart. Look at the screenshots. Unit tests (`npm test`) do not cover level design, or most of the event wiring and phase gating.

Keep scripts and screenshots out of the repo. Report problems you find; log ones that are not being fixed now under "To Fix" in `spec.md`.

## Setup

Run the dev server on its own port, and stop it afterwards. Starting Vite directly means the saved PID is the server itself (`npx vite &` leaves a child running).

```sh
node node_modules/vite/bin/vite.js --port 5260 --strictPort & echo $! > /tmp/vite.pid
# ...
kill $(cat /tmp/vite.pid)
```

In Claude Code cloud sessions, Playwright and Chromium are already installed: `require('playwright')` works from any directory.

## Reading the game state

On the dev server, `window.__game` is the live `GameState`: score, phase, camera and the current `World`. It is not in production builds. Read it to decide what to do and to check results; use real key and touch events to play.

```js
const state = () => page.evaluate(() => {
  const { world, phase, score, level, entryScore } = window.__game;
  const s = world.stores;
  const at = (id) => ({ ...s.position[id], hp: s.health[id]?.current });
  const all = (store) => Object.keys(store).map(at);
  const [player] = Object.keys(s.playerTag);
  return {
    phase, // "start", "playing", "paused", "won", "lost" or "loading"
    score,
    level, // 0 for level 1
    entryScore, // a loss goes back to it
    me: at(player),
    onGround: player in s.grounded,
    anim: s.sprite[player].currentAnimation,
    boss: all(s.bossTag)[0], // undefined once killed
    walkers: all(s.patrolAI),
    spikes: all(s.obstacleTag),
    pickups: all(s.pickupTag), // s.pickup[id].kind says which
    powerUps: s.powerUps[player], // { speed?, damage? }, each with `remaining` ms
    platforms: all(s.solid), // add the collider size to know the edges
  };
});
```

`page.goto` returns before the game has loaded, so wait for `window.__game` first. The game opens on its start screen: press Enter, or tap START. A restart or the next level goes straight into play and replaces `world`, so read it from `__game` each time.

To go straight to level 2, set `__game.phase` and `__game.outcome` to `"won"` in level 1, then press Enter.

The best score is in `__game.best` and in `localStorage` as `fefc-best-score`. A new browser context starts without one, and a first run never claims a record.

World y is 0 for an entity on the ground and negative above it, at any window size.

To test a slow or failed next level, hold or abort `**/levels/level-2.json` with `page.route` (each file is fetched once). For a restart, wrap `HTMLImageElement.prototype.decode` in `addInitScript` and make it wait or throw.

To check that a refactor changes nothing, replace `requestAnimationFrame` in `addInitScript` and call the frames yourself with fixed times. The same bot then gives the same run in two versions, so states and `canvas.toDataURL()` can be compared exactly.

## A bot that wins level 1

Poll about every 12 ms while holding right. This wins in about 20 s.

- **Spikes:** jump when one is 45 to 64 px ahead. Never stop within 100 px of one: standing on it costs a hit per second.
- **Pickups:** jump when one is 100 to 150 px ahead.
- **Enemies:** fire every 220 ms when one is within 450 px. Stop 260 px away, but only on the ground, at the enemy's height. From the last platform, shots pass over the boss.
- **While speed is active** (`powerUps.speed`), jump over a spike when it is 62 to 90 px ahead instead.
- To play without power-ups, call `world.destroyEntity` on the `speed` and `damage` pickups at the start of each level.
- **Always set a time limit**, about 30 s, so a stuck bot ends quickly.
- Holding right and nothing else dies in about 11 s: a quick way to reach GAME OVER.

## A bot that wins level 2

The rules above, plus these. It wins in about 26 s with at most two hits, taken by dropping into a pit just as its walker comes close.

- **Platforms:** with spikes in the gap ahead, jump in the last 20 px of the platform. Ignore spikes and pickups otherwise.
- **Blocks and walls:** on the ground or a step, jump when one is 19 to 80 px ahead (20 is standing against it).
- **Vertical walkers:** if one is in the gap, wait 25 px before the edge and fire until it is dead. They are only hit while level with the player.
- **Boss:** stop near the end of the platform at x 3910 and fire. Shots from the ground pass under it.
- To lose, stop in the first spike bed (x 660 to 1460).

## Touch

Use a context with `hasTouch` and `isMobile`, and send events with CDP `Input.dispatchTouchEvent`.

- **Lifting one of two fingers:** send `touchEnd` with only the finger that lifts. An empty list lifts them all. `touchMove` without the lifted finger sends no `touchend`, and that finger's next tap is lost, which looks like a dead FIRE button.
- **Coordinates:** the canvas fills the window, and the controls are placed in CSS pixels. For a screen's button, `import("/src/rendering/overlay.ts")` in the page and call `overlayLayout(innerWidth, innerHeight, currentScreen(__game, true)).button`. Do not use `canvas.width`, which is in screen pixels. In a window under 510 px high, the level is drawn smaller (`rendering/view.ts`), so world distances are not CSS pixels.
- **Rotating:** call `page.setViewportSize` with width and height swapped, then compute the control positions again.

## Trying a level change without editing files

```js
await page.route("**/levels/level-1.json", async (route) => {
  const level = await (await route.fetch()).json();
  level.entities.find((e) => e.type === "obstacle").x = 680;
  await route.fulfill({ json: level });
});
```

To measure how hard a jump is, repeat it from start points 3 px apart (one frame of running at 60 fps). Read the position in a `requestAnimationFrame` loop inside the page, which is more precise than polling from Playwright. Four pages at once worked well.

## Sound

- To log what plays, wrap `AudioBufferSourceNode.prototype.start` in `addInitScript`.
- `page.evaluate` counts as a user gesture and unlocks audio. CDP `Runtime.evaluate` with `userGesture: false` does not. See the browser checklist in `audio.md` before testing autoplay.
- Chrome's "AudioContext was not allowed to start" warning before the first key press is expected.

## Pause and focus

Playwright pages always count as visible and focused, so dispatch `blur` on `window` yourself, or start headed Chromium with `xvfb-run` and `--remote-debugging-port` and drive it over raw CDP. There, opening another tab or window is a real loss of focus.

## Keeping it quick

- Run desktop and touch at the same time, as separate processes.
- Check bot behaviour before blaming the game. In the first session, both stalls and one early death were bot mistakes.

`meta/plans/game-states.md` and `audio.md` have full browser checklists.

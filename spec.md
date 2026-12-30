fefc-sidescroller/spec.md
# FEFC Sidescroller Spec

## Overview
A simple sidescroller game rendered on an HTML canvas. The player runs, jumps and shoots through a scrolling level of platforms, walkers, spikes and pickups, and wins by killing the boss at the end.

---

## Features

### Done ✅
- ✅ Canvas Rendering: All game visuals are drawn to an HTML canvas, sized to the window.
- ✅ Background Scrolling: A camera follows the player through the level, with a dead zone in which the player moves freely. The background image pans with the camera.
- ✅ Player Sprite:
  - Layered asset-pack sprite sheets (skin, hair, clothing).
  - Sprite is mirrored to face the direction of movement.
- ✅ Player Movement:
  - Arrow keys and WASD supported for left/right movement and jumping.
  - Player position is constrained to the level bounds.
- ✅ Jumping & Gravity:
  - Player can jump when on the ground or a platform.
  - Gravity pulls the player down, with ground collision detection.
- ✅ Asset Loading: Game waits for all images to load before starting. Sounds load in the background and never delay the game.
- ✅ Framerate-independent game loop: Delta time is normalised to 60fps (dt=1.0 at 60fps). All movement, physics, and projectile systems scale by dt so behaviour is consistent at any refresh rate. Delta is capped at 100ms to prevent large position jumps after tab backgrounding.
- ✅ Touch/Mobile Controls: On-screen joystick and fire button. Touch areas match the drawn controls, only new touches fire, and releasing the joystick stops the player.
- ✅ Player Animation: Idle, walk, jump, fall, attack and death animations from sprite sheets.
- ✅ Collision Detection: Collisions with platforms, obstacles, and other entities.
- ✅ Health & Damage: Walkers, the boss and spikes hurt the player on contact, followed by 1 second of invulnerability (i-frames) with a blinking sprite. Projectiles hurt walkers and the boss. Health bars float above the player, walkers and the boss.
- ✅ Obstacles: Floor spikes. They damage the player only, and projectiles and walkers pass through them.
- ✅ Pickups: Coins add to the score, health pickups restore health up to the maximum. Both use the donut sprite for now.
- ✅ Win, Lose & Restart: Killing the boss wins, running out of health loses. An overlay shows the outcome and score. Restart with Enter, or the RESTART button on touch devices. See `meta/plans/game-states.md`.
- ✅ Sound Effects & Music: Looping level music, win and lose jingles, and effects for shooting, hits, jumping, landing and pickups. Mute with M or the on-screen button; the choice is saved. See `audio.md`.

### In Progress 🚧
- 🚧 Level Design: JSON-driven level loader spawns platforms, walkers, obstacles, pickups (coins/health), and the boss from `public/levels/level-1.json`. Still pending: more levels, and a background per level (the image is hardcoded in `assets.ts`).
- 🚧 Score & Progression: Coin/health pickups and a live score HUD are in. Still pending: persistence, high scores, and progress across levels.
- 🚧 Game States: Win, lose and restart are in. Still pending: menus and pause.

### Not Done 🙅‍♂️
- 🙅‍♂️ Power-ups: Speed and damage pickups with a time limit, as proposed in `level-design-research.md`.
- 🙅‍♂️ Resize Repositioning: Recompute entity positions on window resize or rotation so sprites stay at correct ground level and within canvas bounds. `WORLD.groundY` is set once at page load, so restarting does not help.
- 🙅‍♂️ Performance Optimization: Optimize rendering and asset management for smooth gameplay.

---

## Design Goals

- Simple, readable codebase for rapid prototyping.
- Responsive controls and smooth scrolling.
- Easy to extend with new features and assets.

---

## To Fix

### Medium Priority (level design)
- **First spike in level 1 is almost impossible to jump**: the platform at x 850 starts just after the spike at x 720, so a slightly early jump hits the platform's side and drops the player onto the spike. When running at it, only 1 of 7 start points 3 px apart cleared it, and four jumps from the first platform all failed. The other two spikes are fine. Likely fix: move it to x 680 in `public/levels/level-1.json`, which cleared 3 of 6 start points 6 px apart (tried in the browser only). See `.claude/skills/playtest/SKILL.md` for how to measure it.

### Medium Priority (architecture)
- **Global stores limit testability**: ECS stores are module-level singletons. Systems import them directly, making unit tests dependent on shared mutable state. The short-term `resetStores()` utility in `ecs/stores.ts` is in place, used by tests in `beforeEach` and by `restartGame`. The long-term fix — still pending — is a `World` class that owns all stores and the entity counter, with systems accepting a `World` argument. Tests would construct a fresh `World` per test and `entitiesWith` would become `world.query(...)`.
- **`validateLevel` validates rather than parses**: it checks a handful of fields then casts via `asserts data is LevelData`, but the runtime checks don't match the type — `playerSpawn.x/y` are unchecked, `entities` is not verified to be an array, individual entity fields are unverified, and unknown `type` values pass through silently to blow up later in `spawnLevel`. A proper parser would construct `LevelData` field-by-field and reject anything malformed at the boundary.
- **Level loader y-coordinates are resolved too late**: `loadLevel` returns `LevelData` where `entity.y` is still a ground-relative JSON offset. The conversion (`WORLD.groundY + entity.y`) happens inside `spawnLevel`, so the `LevelData` type cannot distinguish unresolved offsets from world positions. Every spawn helper must remember to apply the offset manually — a future entity type could easily skip it. The fix is to resolve positions inside the parser and return a `ParsedLevel` type with world-absolute coordinates, keeping the ground-relative convention entirely inside `loadLevel`.

### Low Priority (flexibility)
- **`PatrolAI.direction` is cardinal-only**: the `Direction` union (`"left" | "right" | "up" | "down"`) is readable but locks patrol to 4 directions. If diagonal or arbitrary-angle patrol is ever needed, switch to a unit vector `{ x: number, y: number }` — loses some readability at the JSON boundary but generalises cleanly.
- **Vertical walkers still get gravity**: the level format accepts `"up"` and `"down"` patrols, but `createWalker` does not add the `flying` tag that turns gravity off. No level uses them yet.

### Low Priority (animation)
- **Sprite animation doesn't catch up after lag spikes**: `updateSpriteAnimation` subtracts one `frameDuration` per tick, so a large delta only advances one frame. The animation temporarily slows down instead of skipping ahead. Cosmetic-only impact.

### Low Priority (rendering)
- **Sprites are drawn smoothed**: `createCanvas` turns image smoothing off, but setting the canvas size resets it. Set it again after every resize.

### Low Priority (gameplay)
- **Controls are not shown to the player**: nothing on screen mentions the movement keys, Space or M.
- **Health pickup on the tick the player dies** would refill the bar behind "GAME OVER". Cannot happen in level 1, where the only health pickup is far from anything harmful.

### Low Priority (code quality)
- **`applyJoystickInput` in wrong module**: `input/touch.ts` contains both one-time setup (`setupTouchInput`) and per-frame logic (`applyJoystickInput`). The per-frame function belongs closer to the game loop, not in the setup module.
- **Unsafe DOM casts in `canvas.ts`**: `getElementById` and `getContext("2d")` are cast with `as` and no null check — throws at runtime with no useful error if the element is missing.
- **`BACKGROUND.sourceWidthDivisor`** is an implementation detail, not an intent. Rename to something like `BACKGROUND_STRIP_COUNT`.
- **`spawnProjectile` silently no-ops** if the donut sprite isn't loaded — no error, and the shoot sound still plays. It cannot happen today, because `main.ts` waits for the sprite.

---

## Inspirations

- Classic 2D platformers (e.g., Mario, Sonic).
- Minimalist, pixel-art style.

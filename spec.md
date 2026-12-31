fefc-sidescroller/spec.md
# FEFC Sidescroller Spec

## Overview
A simple sidescroller game rendered on an HTML canvas. The player runs, jumps and shoots through two scrolling levels of platforms, walkers, spikes and pickups. Killing the boss at the end of a level clears it, and clearing the last one wins the game.

---

## Features

### Done ✅
- ✅ Canvas Rendering: All game visuals are drawn to an HTML canvas, sized to the window at the screen's full pixel density. Sprites are drawn without smoothing, so their pixels stay crisp; the background and joystick are smoothed.
- ✅ Resize & Rotation: The game keeps its place when the window changes size, as world y is relative to the ground and only drawing knows the window height (`rendering/view.ts`). In a window under 510 px high, the level is drawn smaller so that jumps stay on screen; the score, controls and overlay keep their size.
- ✅ Background Scrolling: A camera follows the player through the level, with a dead zone in which the player moves freely. The background image pans with the camera.
- ✅ Player Sprite:
  - Layered asset-pack sprite sheets (skin, hair, clothing).
  - Sprite is mirrored to face the direction of movement. Each level starts facing right.
- ✅ Player Movement:
  - Arrow keys and WASD supported for left/right movement and jumping.
  - Player position is constrained to the level bounds.
- ✅ Jumping & Gravity:
  - Player can jump when on the ground or a platform.
  - Gravity pulls the player down, with ground collision detection.
- ✅ Asset Loading: Game waits for all images to load before starting. Sounds load in the background and never delay the game.
- ✅ Framerate-independent game loop: Delta time is normalised to 60fps (dt=1.0 at 60fps). All movement, physics, and projectile systems scale by dt so behaviour is consistent at any refresh rate. Delta is capped at 100ms to prevent large position jumps after tab backgrounding.
- ✅ Touch/Mobile Controls: On-screen joystick and fire button. Touch areas match the drawn controls, the level is drawn over them so they never hide the player, the joystick steers from the first touch without a slide, only new touches fire, and releasing the joystick stops the player.
- ✅ Player Animation: Idle, walk, jump, fall, attack and death animations from sprite sheets.
- ✅ Collision Detection: Collisions with platforms, obstacles, and other entities.
- ✅ Health & Damage: Walkers, the boss and spikes hurt the player on contact, followed by 1 second of invulnerability (i-frames) with a blinking sprite. Projectiles hurt walkers and the boss. Health bars float above the player, walkers and the boss.
- ✅ Obstacles: Floor spikes. They damage the player only, and projectiles and walkers pass through them.
- ✅ Pickups: Coins add to the score, health pickups restore health up to the maximum. Coins are donuts; the others are round badges with a symbol, drawn as shapes (`rendering/power-ups.ts`).
- ✅ Power-ups: Speed (blue, arrowheads) makes the player run 1.4 times as fast; damage (orange, burst) makes shots take 2 health and glow. Each lasts the seconds given in the level file, and taking another starts the time again. Active ones show under the score with a bar for the time left, which flashes near the end. Speed never ends in mid-air, so a jump always goes as far as it was going to. The time stands still while paused, and nothing carries over to a restart or the next level.
- ✅ Start Screen & Pause: The game opens on a screen with its title and controls (keys, plus touch hints on touch devices). Start with Enter, Space or the START button. Pause with P, Escape or the on-screen button; leaving the tab or window also pauses. Resume with P, Escape, Enter or the RESUME button. While paused, the level and its timers stand still and the sound is suspended. Whatever was held must be pressed again. On-screen buttons work by touch and mouse (`input/screen-buttons.ts`). Screens are listed in `rendering/overlay.ts`, and what they do is in `screen-actions.ts`.
- ✅ Win, Lose & Restart: Killing the boss wins, running out of health loses. An overlay shows the outcome and score. Leave it with Enter or its button.
- ✅ Levels: `LEVELS` in `config.ts` lists them in order. A win leads to the next level with the score kept, and after the last one to level 1 with a score of 0. A loss repeats the level with the score it was entered with. Health is full at every level start. The old level stays on screen until the new one is ready, so a load that fails says so and can be tried again. If the game cannot load at all, the page shows a TRY AGAIN button.
- ✅ Level 1 is flat ground with single platforms and spikes. Level 2 crosses long spike beds on platforms, with floating walkers in the gaps, then walled pits, and ends with a boss on a pedestal behind a floating guard.
- ✅ Sound Effects & Music: Looping level music, win and lose jingles, and effects for shooting, hits, jumping, landing and pickups. Mute with M or the on-screen button; the choice is saved. See `audio.md`.
- ✅ Best Score: The highest score at the end of any level, won or lost, is saved in `localStorage` (`best-score.ts`). The start screen shows it top left, and the end screens next to the score, or as "New best score" when it is beaten. Only a best score from before the current run, which starts with level 1, can be beaten, so a first run claims no record. Junk in storage counts as no best score, and with storage blocked it lasts until the page closes.

### In Progress 🚧
- 🚧 Level Design: JSON-driven level loader spawns platforms, walkers, obstacles, pickups, and the boss from the files in `public/levels`. A malformed file is rejected with an error naming the bad field. Still pending: a background per level (the image is hardcoded in `assets.ts`).

### Not Done 🙅‍♂️
- 🙅‍♂️ Performance Optimization: Optimize rendering and asset management for smooth gameplay.

---

## Design Goals

- Simple, readable codebase for rapid prototyping.
- Responsive controls and smooth scrolling.
- Easy to extend with new features and assets.
- No game state in modules: a `World` (`ecs/world.ts`) owns one level's component stores, entity ids, projectile pool and width, and systems take it as an argument. `GameState.world` is the current one; restarting or changing level replaces it.

---

## To Fix

### Medium Priority (visuals)
- **Characters look sunk into platforms**: someone standing on a platform is drawn with their feet about 32 px below its top. Sprites are drawn with the feet 64 px below the entity's position, which matches the visible floor, but the player's and walkers' colliders end 32 px and 20 px below it, and platforms stop the collider.
- **Coins and shots look the same**: both use `donut.png`, so shots fired near coins are hard to tell from them. Only shots with the damage power-up stand out.

### Low Priority (flexibility)
- **`PatrolAI.direction` is cardinal-only**: the `Direction` union (`"left" | "right" | "up" | "down"`) is readable but locks patrol to 4 directions. If diagonal or arbitrary-angle patrol is ever needed, switch to a unit vector `{ x: number, y: number }` — loses some readability at the JSON boundary but generalises cleanly.

### Low Priority (animation)
- **Sprite animation doesn't catch up after lag spikes**: `updateSpriteAnimation` subtracts one `frameDuration` per tick, so a large delta only advances one frame. The animation temporarily slows down instead of skipping ahead. Cosmetic-only impact.

### Low Priority (gameplay)
- **Health pickup on the tick the player dies** would refill the bar behind "GAME OVER". Not possible in the current levels, where health pickups are out of reach of walkers and spikes.

### Low Priority (code quality)
- **`applyJoystickInput` in wrong module**: `input/touch.ts` contains both one-time setup (`setupTouchInput`) and per-frame logic (`applyJoystickInput`). The per-frame function belongs closer to the game loop, not in the setup module.
- **`BACKGROUND.sourceWidthDivisor`** is an implementation detail, not an intent. Rename to something like `BACKGROUND_STRIP_COUNT`.

---

## Inspirations

- Classic 2D platformers (e.g., Mario, Sonic).
- Minimalist, pixel-art style.

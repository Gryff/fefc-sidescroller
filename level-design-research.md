# Level Design System Research

> **Status:** every step in this document is implemented. Corrected to match the code. See `spec.md` for current status.

## Current State

When this was written, the game had a clean ECS architecture but **no real concept of a "level"**. All of these gaps are closed:

- ~~**No world coordinates** — everything is screen-relative. The "scrolling" system fakes it by shifting the background image offset and clamping the player to trigger zones.~~ ✅ World coordinates + camera system implemented.
- ~~**Ground is a flat line** — `canvasHeight - 200`, no platforms or terrain.~~ ✅ Platforms + `platform-collision` system implemented, spawned from level data.
- ~~**No health/damage** — collisions are detected but have no consequence.~~ ✅ Health + damage system implemented.
- ~~**One hardcoded boss** — placed at `canvas.width / 1.5` in screen coords.~~ ✅ Boss placed in world coords by the level file.
- ~~**No world bounds** — the play area is effectively the canvas width.~~ ✅ `World.width`, set from the level file, with camera clamping.

---

## What Needs to Change

There were **three foundational changes** needed before level data could drive the game. All are done:

### 1. World Coordinate System + Camera

✅ Done. Entities have **world positions** and a **camera** transforms world-to-screen at render time. `camera.ts` replaced the old `scrolling.ts`.

- Camera has an `x` offset (1D follow with a dead zone)
- All rendering subtracts `camera.x` from entity positions
- Player, enemies, platforms all exist in world space
- Level `width` defines how far the camera can scroll

### 2. New ECS Components

All added, in `src/components/components.ts`:

| Component | Purpose |
|---|---|
| ~~`Health`~~ | ~~`{ current: number, max: number }` for player + enemies + boss~~ ✅ Done |
| ~~`Damage`~~ | ~~`{ amount: number }` for obstacles/enemies on contact~~ ✅ Done. I-frames are a separate `Invulnerable` component: `{ remaining: number }` in ms |
| ~~`Solid`~~ | ~~Tag — blocks movement (platforms, walls)~~ ✅ Done |
| ~~`Pickup`~~ | ✅ Done as `{ kind: 'coin' \| 'health' \| 'speed' \| 'damage', value: number }`. `PowerUps` holds the time left of the active ones |
| ~~`PatrolAI`~~ | ~~`{ originX, originY, range, speed, direction }` — direction is a `Direction` string union, not `±1`~~ ✅ Done |
| ~~`BossTag`~~ | ✅ Done. The boss has it as well as `EnemyTag`. It selects the boss hit sound and the win. The boss has no AI and does not move |

### 3. New Systems

| System | What it does |
|---|---|
| ~~`platform-collision`~~ | ~~Resolves solid entity overlaps — player lands on platforms, can't walk through walls~~ ✅ Done |
| ~~`health-damage`~~ | ~~Applies damage from contact with enemies/obstacles~~ ✅ Done, with i-frames counted down by `invulnerability`. Also handles projectile hits |
| ~~`pickup-collection`~~ | ~~Detects player overlap with pickups, applies effect, removes entity~~ ✅ Done, in `pickups.ts` |
| ~~`enemy-ai`~~ | ~~Drives patrol behavior (walk back and forth within range)~~ ✅ Done |
| ~~`camera`~~ | ~~Follows player through the world, replaces current `scrolling.ts`~~ ✅ Done |
| ~~`level-loader`~~ | ~~Reads JSON, spawns all entities into a new `World`~~ ✅ Done, in `src/level/level-loader.ts` (platform, boss, walker, obstacle and pickup types) |

---

## Level JSON Format

What the loader accepts today, with one example of each entity type. The types are in `src/level/level-schema.ts`, and the full levels are in `public/levels`.

```json
{
  "name": "Level 1 - The Gauntlet",
  "world": { "width": 3200 },
  "playerSpawn": { "x": 120, "y": 0 },
  "entities": [
    { "type": "platform", "x": 500, "y": -70, "width": 200, "height": 24 },
    { "type": "obstacle", "subtype": "spikes", "x": 695, "y": 0, "damage": 1 },
    { "type": "pickup", "subtype": "coin", "x": 500, "y": -120, "value": 10 },
    { "type": "pickup", "subtype": "health", "x": 2450, "y": -135, "value": 2 },
    {
      "type": "enemy",
      "subtype": "walker",
      "x": 1200,
      "y": 0,
      "health": 2,
      "damage": 1,
      "patrol": { "range": 120, "speed": 1.5, "direction": "right" }
    },
    {
      "type": "boss",
      "sprite": "/sprites/blackledge.png",
      "x": 2800,
      "y": 0,
      "health": 10,
      "damage": 1,
      "spriteWidth": 96,
      "spriteHeight": 128,
      "frameCount": 2
    }
  ]
}
```

Differences from the original proposal:

- `y` is relative to the ground, negative upwards, as in the game world. Spikes and pickups with `y` 0 rest on the visible floor. The ground is drawn 200 units above the bottom of the window.
- There is no `background` field. The image is hardcoded in `assets.ts`.
- Obstacles have no `width` or `height`. The spike size is in `config.ts`.
- `patrol` also needs a `direction`.
- Pickups are `coin`, `health`, `speed` or `damage` and carry a `value`, which is the time in seconds for the last two. There is no `amount` or `duration`; the strength of the power-ups is in `config.ts`.
- Every field is required and checked when the file loads (`src/level/level-parser.ts`). A bad one stops the load with an error naming it, such as `entities[3].patrol.speed`. Sizes, health, damage, values, patrol range and speed must be above 0.
- A walker with `direction` `up` or `down` floats: it is not affected by gravity, and patrols `range` above and below its `y`.

### Making a level fair

Measured in the browser; the player jumps about 138 high and 144 far. The playtest skill shows how to measure.

- **Platform to platform:** gaps of 100 to 120 are clearable from most of the last 55 px before the edge.
- **Height:** a platform top at -48 is reachable from the ground (-65 is the most that fits on screen). The visible floor is at 64, and a character on a platform has its feet on the top.
- **Room below:** the player and walkers can pass under a platform whose underside is at -20 or higher (more negative).
- **Single spike:** at least 95 between a platform's end and the spike's centre, and 70 between the spike's centre and the next platform.
- **Blocks and walls:** a platform with `height` 64 minus its top, reaching down to the visible floor at 64.
- **Vertical walkers:** keep `y` plus `range` below 0, or they sink into the ground, and leave 30 px or more beside them in a gap.
- **Walkers near walls:** leave a gap of 50 px or more, both for a landing and because a walker pushed against a platform never turns.
- **Speed pickups:** a boosted jump is about 202 far. It makes takeoff zones wider, but lands further along: check how much platform is left if the player keeps holding right. A 60 wide wall before spikes left almost nothing; a 100 wide one leaves 12 frames or more. Do not make a boosted player jump off a wall towards a spike 270 to 300 past it.
- **Phones held upright** show only about 250 px ahead of the player, so keep bosses and guards that close to where they are fought.

### Key Design Decisions

- **Flat entity array** — every entity in the level is one object. No nested sections. Easy to iterate, easy to add new types.
- **`type` discriminator** — the loader switches on `type` to decide which components to attach.
- **World coordinates** — `x` is in world space, not screen space. `y` is relative to the ground.
- **Minimal but extensible** — platforms are just `x, y, width, height`. Enemies have `patrol` config. Pickups have `subtype` + `value`. Boss has sprite info. Each type carries only the fields it needs.
- **One level = one file** — `public/levels/level-1.json` and so on. Add a new one to `LEVELS` in `src/config.ts`.

---

## Entity Type Breakdown

### Platforms

Rectangular solids the player can stand on and collide with. Rendered as colored rectangles. Collision resolution pushes the player out of overlap and sets the `grounded` tag when landing from above.

- Components: `Position`, `Collider`, `Solid`
- No velocity, no AI — completely static

### Obstacles

Environmental hazards that deal damage on contact. Different from enemies — they can't be killed. `spikes` is the only subtype so far, with a static image.

- Components: `Position`, `Collider`, `Sprite`, `Damage`, `ObstacleTag`
- Collision with player triggers damage + invulnerability frames

### Enemies (walkers)

Simple patrol enemies. Walk back and forth on a platform or the ground. Take damage from projectiles. Deal contact damage to the player.

- Components: `Position`, `Velocity`, `Collider`, `Sprite`, `EnemyTag`, `Health`, `Damage`, `PatrolAI`
- AI: move in `direction` at `speed`, reverse when `range` from `originX` is exceeded
- Removed when health reaches 0, with no death animation
- Reuse the existing collision layer/mask system

### Pickups

Collectible items that the player walks over.

| Subtype | Effect | Status |
|---|---|---|
| `coin` | Adds `value` to the score | ✅ Done (not in the original proposal) |
| `health` | Restores `value` HP to player, up to the maximum | ✅ Done |
| `speed` | Player speed times 1.4 for `value` seconds, and until landing | ✅ Done |
| `damage` | Shots fired in the next `value` seconds take 2 health instead of 1 | ✅ Done |

- Components: `Position`, `Collider`, `Pickup`, `PickupTag`, drawn from their kind, without a `Sprite`
- On overlap with player: apply effect, destroy entity
- Coins are drawn as gold coins, the others as badges, by `rendering/power-ups.ts`. Only shots use the donut sprite
- `power-ups.ts` in `systems` counts the time down

### Boss

Special enemy at the end of the level. Has more health than a walker (10 against 2 in level 1) and deals the same damage. It uses the `blackledge` sprite, stands still, and loses health when hit by projectiles. Killing it clears the level.

- Components: same as enemy + `BossTag`, without `Velocity` and `PatrolAI`
- `sprite-animation.ts` animates it (one looping row, `frameCount` from the level), `health-damage.ts` handles projectile hits
- A health bar is drawn above it, as above everything with health

---

## Collision Layer Expansion

✅ Done. The layers and masks in `config.ts`:

```
PLAYER:     0b000001   mask: ENEMY | PLATFORM | OBSTACLE | PICKUP
ENEMY:      0b000010   mask: PLAYER | PROJECTILE | PLATFORM
PROJECTILE: 0b000100   mask: ENEMY
PLATFORM:   0b001000   mask: PLAYER | ENEMY
OBSTACLE:   0b010000   mask: PLAYER
PICKUP:     0b100000   mask: PLAYER
```

Platform collision is special — it needs to **resolve** overlaps (push entities out), not just detect them. `platform-collision.ts` does this, separately from the event recording in `collision.ts`.

---

## Implementation Order

Built in layers, each one testable independently:

1. ~~**World coords + camera** — Replace scrolling system, make rendering camera-aware. Game looks the same but is now world-coordinate based.~~ ✅ Done
2. ~~**Platforms** — Add `Solid` component, `PLATFORM` collision layer, and a `platform-collision` system that resolves overlaps directionally. Spawn a handful of hardcoded platforms in world space so the system can be developed and tested without a level loader. Player can now jump between platforms.~~ ✅ Done
3. ~~**Level loader** — Read JSON, spawn platform entities from data. Replaces hardcoded platforms.~~ ✅ Done (all entities are loaded from `public/levels/level-1.json`)
4. ~~**Health + damage system** — Add health to player and boss. Existing projectile hits now reduce boss HP. Contact damage from boss hurts player. HUD shows health.~~ ✅ Done (health is shown by floating bars, not in the HUD)
5. ~~**Enemies** — Walker enemies with patrol AI, spawned from level data. Take damage from projectiles, deal contact damage.~~ ✅ Done (component-driven contact damage via `Damage`; walker uses asset-pack character sprites rather than a colored rect)
6. ~~**Obstacles** — Static hazards loaded from level data that deal damage.~~ ✅ Done (floor spikes)
7. ~~**Pickups** — Health and power-up items scattered through the level.~~ ✅ Done
8. ~~**Level completion** — Boss death triggers win state.~~ ✅ Done (see `meta/plans/game-states.md`). A level without a boss cannot be won. The next level follows (`enterNextLevel` in `src/game-state.ts`).

---

## Testing the Platform System

✅ Implemented in `src/__tests__/platform-collision.test.ts` — all 10 cases below are covered.

Platform collision is the first system with a **resolution phase**, so it warrants thorough unit tests. Use the existing vitest pattern (see `src/__tests__/collision.test.ts`): make a new `World`, create entities, invoke the system directly, assert on store state.

### `platform-collision.test.ts` cases

1. **Land from above** — falling entity overlapping platform top snaps to platform top, `velocity.y` zeros, `grounded` is set.
2. **No-op when clear** — entity resting above platform with no overlap is not moved.
3. **Bonk from below** — rising entity overlapping platform bottom snaps down, upward `velocity.y` is cancelled.
4. **Block from left** — entity moving right into platform side snaps to platform's left edge, `velocity.x` zeros.
5. **Block from right** — mirror of #4.
6. **Shallowest-axis resolution** — corner overlap resolves along the axis with smaller penetration (standard MTV behavior).
7. **Mask filtering** — entities not masked against `PLATFORM` (e.g. projectiles) pass through; no resolution applied.
8. **Multiple platforms** — entity falling through a gap between stacked platforms lands on the higher one.
9. **`grounded` clears** — entity walked off a platform edge is no longer grounded next tick.
10. **Platforms are static** — platform position/velocity unchanged after resolution.

### Out of scope for these tests

- Rendering (colored rectangles) — visual, covered manually.
- Level JSON loading — belongs to the level-loader step.
- Config bitmask assertions — tautological; mask behavior is exercised end-to-end by cases #1 and #7.

---

## What Stays the Same

The core architecture was solid for this. What the level work left in place:

- **ECS pattern** — sparse stores + systems + queries. New components/systems slot right in.
- **Sprite/animation system** — works for any entity already.
- **Input system** — same controls; `player-input.ts` now sets velocity instead of position.
- **Projectile system** — pool + spawn. Hits now reduce enemy HP via `health-damage` system.
- **Game loop structure** — just more systems added to the `update()` call.

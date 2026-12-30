import { beforeEach, describe, expect, it } from "vitest";
import {
  COLLIDER_SIZE,
  COLLISION_LAYER,
  COLLISION_MASK,
  LANDING,
  WORLD,
} from "../config";
import {
  collider,
  createEntity,
  input,
  playerTag,
  position,
  resetStores,
  solid,
  velocity,
} from "../ecs/stores";
import { createGameState } from "../game-state";
import { updateLanding } from "../systems/landing";
import { resolveWorldGround, updatePhysics } from "../systems/physics";
import { updatePlatformCollision } from "../systems/platform-collision";
import type { PlayerState } from "../types";

const FRAME_MS = 1000 / 60;
const PLATFORM_Y = WORLD.groundY - 300;
const PLATFORM_HEIGHT = 24;
const { height, offsetY } = COLLIDER_SIZE.PLAYER;
// Player position.y when standing on each surface.
const ON_FLOOR = WORLD.groundY;
const ON_PLATFORM = PLATFORM_Y - PLATFORM_HEIGHT / 2 - height / 2 - offsetY;

let player: PlayerState;
let playerId: number;

// One tick of the movement systems, in game-loop order.
function tick(delta = FRAME_MS): boolean {
  updatePhysics(delta / FRAME_MS);
  updatePlatformCollision();
  resolveWorldGround();
  return updateLanding(player, delta);
}

function countLandings(ticks: number): number {
  let landings = 0;
  for (let i = 0; i < ticks; i++) if (tick()) landings++;
  return landings;
}

beforeEach(() => {
  resetStores();
  player = createGameState().player;

  const platformId = createEntity();
  solid[platformId] = true;
  position[platformId] = { x: 0, y: PLATFORM_Y };
  collider[platformId] = {
    width: 200,
    height: PLATFORM_HEIGHT,
    offsetX: 0,
    offsetY: 0,
    layer: COLLISION_LAYER.PLATFORM,
    mask: COLLISION_MASK.PLATFORM,
  };

  playerId = createEntity();
  playerTag[playerId] = true;
  velocity[playerId] = { x: 0, y: 0 };
  input[playerId] = { left: false, right: false, up: false };
  collider[playerId] = {
    ...COLLIDER_SIZE.PLAYER,
    layer: COLLISION_LAYER.PLAYER,
    mask: COLLISION_MASK.PLAYER,
  };
});

describe.each([
  ["the floor", 1000, ON_FLOOR],
  ["a platform", 0, ON_PLATFORM],
])("updateLanding on %s", (_, x, standingY) => {
  beforeEach(() => {
    position[playerId] = { x, y: standingY };
  });

  it("is silent after a spawn and while standing", () => {
    tick(0); // the game's first tick has a zero delta
    expect(countLandings(300)).toBe(0);
  });

  it("is silent after a tick with a zero delta", () => {
    countLandings(10);
    tick(0);
    expect(countLandings(10)).toBe(0);
  });

  it("fires once after a fall", () => {
    position[playerId].y = standingY - 100;
    expect(countLandings(120)).toBe(1);
    expect(position[playerId].y).toBeCloseTo(standingY);
  });

  it("fires once per jump", () => {
    countLandings(10);
    for (let i = 0; i < 2; i++) {
      input[playerId].up = true;
      tick();
      input[playerId].up = false;
      expect(countLandings(120)).toBe(1);
    }
  });
});

describe("updateLanding air time", () => {
  it("ignores a drop shorter than the minimum", () => {
    position[playerId] = { x: 1000, y: ON_FLOOR - 1 };
    tick();
    expect(player.airMs).toBeGreaterThan(0);
    expect(player.airMs).toBeLessThan(LANDING.minAirMs);
    expect(countLandings(10)).toBe(0);
    expect(player.airMs).toBe(0);
  });

  it("does nothing without a player", () => {
    resetStores();
    expect(updateLanding(player, FRAME_MS)).toBe(false);
    expect(player.airMs).toBe(0);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COLLISION_LAYER,
  COLLISION_MASK,
  PICKUP_VISUAL,
  SPIKES,
} from "../config";
import { loadLevel, spawnLevel } from "../level/level-loader";
import type { LevelData } from "../level/level-schema";

vi.mock("../components/components", () => ({
  createSprite: vi.fn().mockResolvedValue({
    image: {},
    width: 96,
    height: 128,
    frameCount: 2,
    currentFrame: 0,
  }),
  // A new one for each entity, as they set their own scale.
  createAnimatedSprite: vi.fn().mockImplementation(() => Promise.resolve({
    image: {},
    width: 80,
    height: 64,
    frameCount: 5,
    currentFrame: 0,
    animations: {},
    currentAnimation: "idle",
    animationElapsed: 0,
  })),
}));

function makeFixture(overrides: Partial<LevelData> = {}): LevelData {
  return {
    name: "Test Level",
    world: { width: 5000 },
    playerSpawn: { x: 100, y: 0 },
    entities: [],
    ...overrides,
  };
}

describe("spawnLevel", () => {
  it("spawns platforms at correct world positions", async () => {
    const data = makeFixture({
      entities: [
        { type: "platform", x: 500, y: -70, width: 200, height: 24 },
        { type: "platform", x: 900, y: -50, width: 150, height: 32 },
      ],
    });

    const { collider, position, solid } = (await spawnLevel(data)).stores;

    const platformIds = Object.keys(solid).map(Number);
    expect(platformIds).toHaveLength(2);

    const positions = platformIds.map((id) => position[id]);
    expect(positions).toContainEqual({ x: 500, y: -70 });
    expect(positions).toContainEqual({ x: 900, y: -50 });

    const colliders = platformIds.map((id) => collider[id]);
    expect(colliders).toContainEqual(
      expect.objectContaining({ width: 200, height: 24 }),
    );
    expect(colliders).toContainEqual(
      expect.objectContaining({ width: 150, height: 32 }),
    );
  });

  it("spawns boss with correct health and world position", async () => {
    const data = makeFixture({
      entities: [
        {
          type: "boss",
          sprite: "/sprites/boss.png",
          x: 4000,
          y: -20,
          health: 8,
          damage: 1,
          spriteWidth: 96,
          spriteHeight: 128,
          frameCount: 2,
        },
      ],
    });

    const { bossTag, damage, enemyTag, health, position } = (await spawnLevel(data)).stores;

    const bossId = Number(Object.keys(enemyTag)[0]);
    expect(health[bossId]).toEqual({ current: 8, max: 8 });
    expect(position[bossId]).toEqual({ x: 4000, y: -20 });
    expect(damage[bossId]).toEqual({ amount: 1 });
    expect(bossTag[bossId]).toBe(true);
  });

  it("spawns walker enemy with patrol, damage, health, and enemy-layer collider", async () => {
    const data = makeFixture({
      entities: [
        {
          type: "enemy",
          subtype: "walker",
          x: 1200,
          y: 0,
          health: 2,
          damage: 1,
          patrol: { range: 120, speed: 1.5, direction: "right" },
        },
      ],
    });

    const { bossTag, collider, damage, enemyTag, health, patrolAI, position, velocity } = (await spawnLevel(data)).stores;

    const walkerId = Number(Object.keys(enemyTag)[0]);
    expect(position[walkerId]).toEqual({ x: 1200, y: 0 });
    expect(velocity[walkerId]).toEqual({ x: 0, y: 0 });
    expect(bossTag[walkerId]).toBeUndefined();
    expect(health[walkerId]).toEqual({ current: 2, max: 2 });
    expect(damage[walkerId]).toEqual({ amount: 1 });
    expect(patrolAI[walkerId]).toEqual({
      originX: 1200,
      originY: 0,
      range: 120,
      speed: 1.5,
      direction: "right",
    });
    expect(collider[walkerId].layer).toBe(COLLISION_LAYER.ENEMY);
    expect(collider[walkerId].mask).toBe(COLLISION_MASK.ENEMY);
  });

  it.each([
    ["up", true],
    ["down", true],
    ["left", undefined],
    ["right", undefined],
  ] as const)("sets flying on a walker patrolling %s: %s", async (direction, expected) => {
    const data = makeFixture({
      entities: [
        {
          type: "enemy",
          subtype: "walker",
          x: 1200,
          y: -150,
          health: 2,
          damage: 1,
          patrol: { range: 60, speed: 1.5, direction },
        },
      ],
    });

    const { enemyTag, flying } = (await spawnLevel(data)).stores;

    const walkerId = Number(Object.keys(enemyTag)[0]);
    expect(flying[walkerId]).toBe(expected);
  });

  it("spawns spikes with obstacle tag, damage, and obstacle-layer collider", async () => {
    const data = makeFixture({
      entities: [
        { type: "obstacle", subtype: "spikes", x: 720, y: 0, damage: 1 },
      ],
    });

    const { collider, damage, health, obstacleTag, position, solid } = (await spawnLevel(data)).stores;

    const spikeId = Number(Object.keys(obstacleTag)[0]);
    expect(obstacleTag[spikeId]).toBe(true);
    expect(damage[spikeId]).toEqual({ amount: 1 });
    expect(collider[spikeId].layer).toBe(COLLISION_LAYER.OBSTACLE);
    expect(collider[spikeId].mask).toBe(COLLISION_MASK.OBSTACLE);
    // Sprite bottom rests on the visible floor line (floorOffset below the ground):
    // center is half the scaled height above it.
    expect(position[spikeId]).toEqual({
      x: 720,
      y: SPIKES.floorOffset - (SPIKES.frameHeight * SPIKES.scale) / 2,
    });
    expect(health[spikeId]).toBeUndefined();
    expect(solid[spikeId]).toBeUndefined();
  });

  it("resolves a negative spike y as an offset above ground (e.g. on a platform)", async () => {
    const data = makeFixture({
      entities: [
        { type: "obstacle", subtype: "spikes", x: 500, y: -82, damage: 1 },
      ],
    });

    const { obstacleTag, position } = (await spawnLevel(data)).stores;

    const spikeId = Number(Object.keys(obstacleTag)[0]);
    expect(position[spikeId]).toEqual({
      x: 500,
      y:
        -82 +
        SPIKES.floorOffset -
        (SPIKES.frameHeight * SPIKES.scale) / 2,
    });
  });

  it("spawns a coin pickup with pickup tag, value, and pickup-layer collider", async () => {
    const data = makeFixture({
      entities: [
        { type: "pickup", subtype: "coin", x: 500, y: -120, value: 10 },
      ],
    });

    const { collider, health, pickup, pickupTag, position, solid } = (await spawnLevel(data)).stores;

    const pickupId = Number(Object.keys(pickupTag)[0]);
    expect(pickupTag[pickupId]).toBe(true);
    expect(pickup[pickupId]).toEqual({ kind: "coin", value: 10 });
    expect(collider[pickupId].layer).toBe(COLLISION_LAYER.PICKUP);
    expect(collider[pickupId].mask).toBe(COLLISION_MASK.PICKUP);
    expect(position[pickupId]).toEqual({
      x: 500,
      y:
        -120 +
        PICKUP_VISUAL.floorOffset -
        PICKUP_VISUAL.height / 2,
    });
    // Collectibles carry no health and are not solid.
    expect(health[pickupId]).toBeUndefined();
    expect(solid[pickupId]).toBeUndefined();
  });

  it("spawns a health pickup carrying its restore value", async () => {
    const data = makeFixture({
      entities: [
        { type: "pickup", subtype: "health", x: 800, y: 0, value: 2 },
      ],
    });

    const { pickup, pickupTag } = (await spawnLevel(data)).stores;

    const pickupId = Number(Object.keys(pickupTag)[0]);
    expect(pickup[pickupId]).toEqual({ kind: "health", value: 2 });
  });

  it("spawns player at resolved world position and sets playerTag", async () => {
    const data = makeFixture({ playerSpawn: { x: 200, y: -10 } });

    const { playerTag, position } = (await spawnLevel(data)).stores;

    const playerId = Number(Object.keys(playerTag)[0]);
    expect(position[playerId]).toEqual({ x: 200, y: -10 });
    expect(playerTag[playerId]).toBe(true);
  });

  it("lets the drawn feet of the player and walkers reach down to a platform", async () => {
    const data = makeFixture({
      entities: [
        {
          type: "enemy",
          subtype: "walker",
          x: 500,
          y: 0,
          health: 2,
          damage: 1,
          patrol: { range: 100, speed: 1, direction: "left" },
        },
      ],
    });

    const { collider, playerTag, patrolAI, sprite } = (await spawnLevel(data)).stores;

    for (const id of [...Object.keys(playerTag), ...Object.keys(patrolAI)].map(Number)) {
      const { height, offsetY, feetBelow } = collider[id];
      const { height: frameHeight, scale = 1 } = sprite[id];
      // The art reaches the bottom of its frame, which is centred on the position.
      expect(offsetY + height / 2 + (feetBelow ?? 0)).toBe((frameHeight * scale) / 2);
    }
  });

  it("gives the World the width from the level", async () => {
    const data = makeFixture({ world: { width: 7500 } });

    expect((await spawnLevel(data)).width).toBe(7500);
  });

  it("gives platforms the PLATFORM collision layer and boss the ENEMY layer", async () => {
    const data = makeFixture({
      entities: [
        { type: "platform", x: 100, y: -40, width: 100, height: 20 },
        {
          type: "boss",
          sprite: "/sprites/boss.png",
          x: 3000,
          y: 0,
          health: 5,
          damage: 1,
          spriteWidth: 96,
          spriteHeight: 128,
          frameCount: 2,
        },
      ],
    });

    const { collider, enemyTag, solid } = (await spawnLevel(data)).stores;

    const platformId = Number(Object.keys(solid)[0]);
    expect(collider[platformId].layer).toBe(COLLISION_LAYER.PLATFORM);
    expect(collider[platformId].mask).toBe(COLLISION_MASK.PLATFORM);

    const bossId = Number(Object.keys(enemyTag)[0]);
    expect(collider[bossId].layer).toBe(COLLISION_LAYER.ENEMY);
    expect(collider[bossId].mask).toBe(COLLISION_MASK.ENEMY);
  });
});

describe("loadLevel", () => {
  const level: LevelData = {
    name: "Fetched Level",
    world: { width: 4000 },
    playerSpawn: { x: 50, y: 0 },
    entities: [],
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubFetch(response: Response) {
    const mockFetch = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", mockFetch);
    return mockFetch;
  }

  it("fetches and parses the level file", async () => {
    const mockFetch = stubFetch(Response.json(level));

    expect(await loadLevel("/levels/test.json")).toEqual(level);
    expect(mockFetch).toHaveBeenCalledWith("/levels/test.json");
  });

  it("names the file and the bad field", async () => {
    stubFetch(Response.json({ ...level, world: { width: 0 } }));

    await expect(loadLevel("/levels/test.json")).rejects.toThrow(
      "Invalid level /levels/test.json: world.width must be a finite number above 0, got 0",
    );
  });

  it("names a file that is not JSON", async () => {
    stubFetch(new Response("<!doctype html>"));

    await expect(loadLevel("/levels/test.json")).rejects.toThrow(
      "Invalid level /levels/test.json: ",
    );
  });

  it("names a file that is missing", async () => {
    stubFetch(new Response("", { status: 404 }));

    await expect(loadLevel("/levels/test.json")).rejects.toThrow(
      "Cannot load /levels/test.json: HTTP 404",
    );
  });
});

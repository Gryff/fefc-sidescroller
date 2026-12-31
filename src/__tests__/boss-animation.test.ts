import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOSS, CHARACTER_ANIMATIONS } from "../config";
import { createBoss, createWalker } from "../ecs/entities";
import { World } from "../ecs/world";
import { updateSpriteAnimation } from "../systems/sprite-animation";

let world = new World(3200);
let { bossTag, patrolAI, sprite } = world.stores;

const WALK_FRAME_MS = CHARACTER_ANIMATIONS.walk.frameDuration;
const WALK_FRAMES_PER_BOSS_FRAME = BOSS.frameDuration / WALK_FRAME_MS;

async function spawnWalkerThenBoss(
  frameCount = 2,
): Promise<{ walkerId: number; bossId: number }> {
  await createWalker(world, {
    x: 100,
    y: 0,
    health: 2,
    damage: 1,
    range: 50,
    speed: 1,
    direction: "right",
  });
  await createBoss(world, {
    sprite: "/sprites/boss.png",
    x: 500,
    y: 0,
    health: 10,
    damage: 1,
    spriteWidth: 96,
    spriteHeight: 128,
    frameCount,
  });
  const walkerId = Number(Object.keys(patrolAI)[0]);
  const bossId = Number(Object.keys(bossTag)[0]);
  return { walkerId, bossId };
}

describe("boss animation", () => {
  beforeEach(() => {
    world = new World(3200);
    ({ bossTag, patrolAI, sprite } = world.stores);
    vi.stubGlobal(
      "Image",
      class {
        src = "";
        decode = (): Promise<void> => Promise.resolve();
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("toggles the boss frame every 500 ms", async () => {
    const { bossId } = await spawnWalkerThenBoss();

    updateSpriteAnimation(world, 499);
    expect(sprite[bossId].currentFrame).toBe(0);
    updateSpriteAnimation(world, 1);
    expect(sprite[bossId].currentFrame).toBe(1);
    updateSpriteAnimation(world, 500);
    expect(sprite[bossId].currentFrame).toBe(0);
  });

  it("plays every frame of a boss with more than two, then loops", async () => {
    const { bossId } = await spawnWalkerThenBoss(4);

    const frames: number[] = [];
    for (let i = 0; i < 5; i++) {
      updateSpriteAnimation(world, BOSS.frameDuration);
      frames.push(sprite[bossId].currentFrame);
    }

    expect(frames).toEqual([1, 2, 3, 0, 1]);
  });

  it("does not change the pace of a walker spawned before it", async () => {
    const { walkerId, bossId } = await spawnWalkerThenBoss();

    for (let i = 1; i <= WALK_FRAMES_PER_BOSS_FRAME; i++) {
      updateSpriteAnimation(world, WALK_FRAME_MS);
      expect(sprite[walkerId].currentFrame).toBe(i);
    }
    expect(sprite[bossId].currentFrame).toBe(1);
  });

  it("leaves walkers alone once the boss is destroyed", async () => {
    const { walkerId, bossId } = await spawnWalkerThenBoss();
    world.destroyEntity(bossId);

    for (let i = 1; i <= WALK_FRAMES_PER_BOSS_FRAME; i++) {
      updateSpriteAnimation(world, WALK_FRAME_MS);
      expect(sprite[walkerId].currentFrame).toBe(i);
    }
    expect(bossTag[bossId]).toBeUndefined();
    expect(sprite[bossId]).toBeUndefined();
  });
});

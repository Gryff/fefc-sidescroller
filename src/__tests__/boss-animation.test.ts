import { beforeEach, describe, expect, it, vi } from "vitest";
import { BOSS } from "../config";
import { createBoss, createWalker } from "../ecs/entities";
import {
  bossTag,
  destroyEntity,
  patrolAI,
  resetStores,
  sprite,
} from "../ecs/stores";
import { updateBossAnimation } from "../systems/boss-animation";

// Fresh object per call, so entities don't share a sprite.
vi.mock("../components/components", () => ({
  createSprite: vi.fn(() => Promise.resolve({ image: {}, currentFrame: 0 })),
  createAnimatedSprite: vi.fn(() => Promise.resolve({ image: {}, currentFrame: 0 })),
}));

async function spawnWalkerThenBoss(): Promise<{ walkerId: number; bossId: number }> {
  await createWalker({
    x: 100,
    y: 0,
    health: 2,
    damage: 1,
    range: 50,
    speed: 1,
    direction: "right",
  });
  await createBoss({
    sprite: "/sprites/boss.png",
    x: 500,
    y: 0,
    health: 10,
    damage: 1,
    spriteWidth: 96,
    spriteHeight: 128,
    frameCount: 2,
  });
  const walkerId = Number(Object.keys(patrolAI)[0]);
  const bossId = Number(Object.keys(sprite).find((id) => Number(id) !== walkerId));
  return { walkerId, bossId };
}

describe("updateBossAnimation", () => {
  beforeEach(() => {
    resetStores();
  });

  it("toggles the boss frame, not a walker spawned before it", async () => {
    const { walkerId, bossId } = await spawnWalkerThenBoss();
    const state = { elapsed: 0, frame: 0 };

    updateBossAnimation(state, BOSS.animInterval);
    expect(sprite[bossId].currentFrame).toBe(1);
    expect(sprite[walkerId].currentFrame).toBe(0);

    updateBossAnimation(state, BOSS.animInterval);
    expect(sprite[bossId].currentFrame).toBe(0);
    expect(sprite[walkerId].currentFrame).toBe(0);
  });

  it("leaves walkers alone once the boss is destroyed", async () => {
    const { walkerId, bossId } = await spawnWalkerThenBoss();
    destroyEntity(bossId);

    updateBossAnimation({ elapsed: 0, frame: 0 }, BOSS.animInterval);

    expect(bossTag[bossId]).toBeUndefined();
    expect(sprite[walkerId].currentFrame).toBe(0);
  });
});

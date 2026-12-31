import { beforeEach, describe, expect, it, vi } from "vitest";
import { createWalker } from "../ecs/entities";
import { World } from "../ecs/world";
import { updateEnemyAI } from "../systems/enemy-ai";
import { resolveWorldGround, updatePhysics } from "../systems/physics";

let world = new World(3200);
let { patrolAI, position, velocity } = world.stores;

vi.mock("../components/components", () => ({
  createAnimatedSprite: vi.fn().mockResolvedValue({
    image: {},
    width: 80,
    height: 64,
    frameCount: 5,
    currentFrame: 0,
    animations: {},
    currentAnimation: "walk",
    animationElapsed: 0,
  }),
}));

describe("updateEnemyAI", () => {
  beforeEach(() => {
    world = new World(3200);
    ({ patrolAI, position, velocity } = world.stores);
  });

  it("sets positive velocity.x when direction is 'right'", () => {
    const id = world.createEntity();
    position[id] = { x: 100, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    patrolAI[id] = {
      originX: 100,
      originY: 0,
      range: 50,
      speed: 2,
      direction: "right",
    };

    updateEnemyAI(world);

    expect(velocity[id].x).toBe(2);
    expect(velocity[id].y).toBe(0);
  });

  it("sets negative velocity.x when direction is 'left'", () => {
    const id = world.createEntity();
    position[id] = { x: 100, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    patrolAI[id] = {
      originX: 100,
      originY: 0,
      range: 50,
      speed: 2,
      direction: "left",
    };

    updateEnemyAI(world);

    expect(velocity[id].x).toBe(-2);
    expect(velocity[id].y).toBe(0);
  });

  it("flips from right to left when exceeding +range", () => {
    const id = world.createEntity();
    position[id] = { x: 150, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    patrolAI[id] = {
      originX: 100,
      originY: 0,
      range: 50,
      speed: 2,
      direction: "right",
    };

    updateEnemyAI(world);

    expect(patrolAI[id].direction).toBe("left");
    expect(velocity[id].x).toBeLessThan(0);
  });

  it("flips from left to right when passing -range", () => {
    const id = world.createEntity();
    position[id] = { x: 50, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    patrolAI[id] = {
      originX: 100,
      originY: 0,
      range: 50,
      speed: 2,
      direction: "left",
    };

    updateEnemyAI(world);

    expect(patrolAI[id].direction).toBe("right");
    expect(velocity[id].x).toBeGreaterThan(0);
  });

  it("skips entities missing required components without throwing", () => {
    const id = world.createEntity();
    patrolAI[id] = {
      originX: 0,
      originY: 0,
      range: 50,
      speed: 2,
      direction: "right",
    };
    // No position or velocity.

    expect(() => updateEnemyAI(world)).not.toThrow();
  });

  it("captures originX at spawn via createWalker", async () => {
    await createWalker(world, {
      x: 500,
      y: 200,
      health: 2,
      damage: 1,
      range: 100,
      speed: 1,
      direction: "right",
    });

    const ids = Object.keys(patrolAI).map(Number);
    expect(ids).toHaveLength(1);
    const id = ids[0];
    expect(patrolAI[id].originX).toBe(500);
    expect(patrolAI[id].originY).toBe(200);
  });

  it("sets vertical velocity for 'up'/'down' directions (flyer shape)", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 100 };
    velocity[id] = { x: 0, y: 0 };
    patrolAI[id] = {
      originX: 0,
      originY: 100,
      range: 50,
      speed: 3,
      direction: "down",
    };

    updateEnemyAI(world);

    expect(velocity[id].x).toBe(0);
    expect(velocity[id].y).toBe(3);
  });

  it.each(["up", "down"] as const)(
    "keeps a walker patrolling %s within its range, without falling",
    async (direction) => {
      await createWalker(world, {
        x: 500,
        y: -150,
        health: 2,
        damage: 1,
        range: 10,
        speed: 0.25, // slower than gravity pulls in one tick
        direction,
      });
      const [id] = Object.keys(patrolAI).map(Number);

      const ys: number[] = [];
      for (let tick = 0; tick < 400; tick++) {
        updateEnemyAI(world);
        updatePhysics(world, 1);
        resolveWorldGround(world);
        ys.push(position[id].y);
      }

      expect(Math.min(...ys)).toBe(-160);
      expect(Math.max(...ys)).toBe(-140);
    },
  );
});

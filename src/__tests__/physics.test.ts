import { beforeEach, describe, expect, it } from "vitest";
import { PHYSICS, PLAYER } from "../config";
import { World } from "../ecs/world";
import { updatePhysics } from "../systems/physics";

let world = new World(3200);
let { flying, grounded, input, playerTag, position, velocity } = world.stores;

describe("updatePhysics", () => {
  beforeEach(() => {
    world = new World(3200);
    ({ flying, grounded, input, playerTag, position, velocity } = world.stores);
  });

  it("integrates horizontal velocity into position", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 2, y: 0 };
    flying[id] = true; // isolate from gravity

    updatePhysics(world, 1);

    expect(position[id].x).toBe(2);
  });

  it("applies gravity to velocity.y and integrates into position", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 0, y: 0 };

    updatePhysics(world, 1);

    expect(velocity[id].y).toBe(PHYSICS.gravity);
    expect(position[id].y).toBe(PHYSICS.gravity);
  });

  it("scales velocity change and position change by dt", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 3, y: 0 };

    updatePhysics(world, 2);

    expect(velocity[id].y).toBe(PHYSICS.gravity * 2);
    expect(position[id].x).toBe(6);
    expect(position[id].y).toBe(PHYSICS.gravity * 2 * 2);
  });

  it("applies jump impulse when player has input.up and is grounded", () => {
    const id = world.createEntity();
    playerTag[id] = true;
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    input[id] = { left: false, right: false, up: true, fire: false };
    grounded[id] = true;

    updatePhysics(world, 1);

    // After jump impulse (PLAYER.jumpStrength) and then one gravity tick.
    expect(velocity[id].y).toBe(PLAYER.jumpStrength + PHYSICS.gravity);
    expect(grounded[id]).toBeUndefined();
  });

  it("reports a jump only on the tick the impulse is applied", () => {
    const id = world.createEntity();
    playerTag[id] = true;
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    input[id] = { left: false, right: false, up: false, fire: false };
    grounded[id] = true;

    expect(updatePhysics(world, 1).playerJumped).toBe(false);
    input[id].up = true;
    expect(updatePhysics(world, 1).playerJumped).toBe(true);
    // Still held, but now in the air.
    expect(updatePhysics(world, 1).playerJumped).toBe(false);
  });

  it("does not apply jump impulse to non-player velocity-bearing entities", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 0, y: 0 };

    updatePhysics(world, 1);

    // Only gravity-driven change, no jump impulse.
    expect(velocity[id].y).toBe(PHYSICS.gravity);
  });

  it("skips gravity for entities tagged flying", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    velocity[id] = { x: 0, y: 0 };
    flying[id] = true;

    updatePhysics(world, 1);

    expect(velocity[id].y).toBe(0);
    expect(position[id].y).toBe(0);
  });
});

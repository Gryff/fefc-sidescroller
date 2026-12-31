import { beforeEach, describe, expect, it } from "vitest";
import { updatePickups } from "../systems/pickups";
import { World } from "../ecs/world";

let world = new World(3200);
let { collisionEvents, health, pickup, pickupTag, playerTag } = world.stores;

describe("updatePickups", () => {
  beforeEach(() => {
    world = new World(3200);
    ({ collisionEvents, health, pickup, pickupTag, playerTag } = world.stores);
  });

  function makePlayer(current = 3, max = 5): number {
    const id = world.createEntity();
    playerTag[id] = true;
    health[id] = { current, max };
    return id;
  }

  it.each([
    ["coin", 10],
    ["coin", 0],
    ["health", 2],
  ] as const)("reports a collected %s worth %i", (kind, value) => {
    const playerId = makePlayer();
    const pickupId = world.createEntity();
    pickup[pickupId] = { kind, value };
    collisionEvents[pickupId] = { collidingWith: [playerId] };

    expect(updatePickups(world)).toEqual([{ type: "pickup", kind, value }]);
    expect(updatePickups(world)).toEqual([]);
  });

  it("reports nothing for a health pickup the player cannot use", () => {
    const playerId = makePlayer();
    delete health[playerId];
    const pickupId = world.createEntity();
    pickup[pickupId] = { kind: "health", value: 1 };
    collisionEvents[pickupId] = { collidingWith: [playerId] };

    expect(updatePickups(world)).toEqual([]);
    expect(pickup[pickupId]).toBeUndefined();
  });

  it("reports a coin's value and destroys the coin", () => {
    const playerId = makePlayer();
    const coinId = world.createEntity();
    pickup[coinId] = { kind: "coin", value: 10 };
    pickupTag[coinId] = true;
    collisionEvents[coinId] = { collidingWith: [playerId] };

    const events = updatePickups(world);

    expect(events).toEqual([{ type: "pickup", kind: "coin", value: 10 }]);
    expect(pickup[coinId]).toBeUndefined();
    expect(pickupTag[coinId]).toBeUndefined();
  });

  it("heals the player for a health pickup, capped at max", () => {
    const playerId = makePlayer(3, 5);
    const healthId = world.createEntity();
    pickup[healthId] = { kind: "health", value: 10 };
    pickupTag[healthId] = true;
    collisionEvents[healthId] = { collidingWith: [playerId] };

    const events = updatePickups(world);

    expect(events).toEqual([{ type: "pickup", kind: "health", value: 10 }]);
    expect(health[playerId].current).toBe(5);
    expect(pickup[healthId]).toBeUndefined();
  });

  it("heals up to the value when below max", () => {
    const playerId = makePlayer(1, 5);
    const healthId = world.createEntity();
    pickup[healthId] = { kind: "health", value: 2 };
    pickupTag[healthId] = true;
    collisionEvents[healthId] = { collidingWith: [playerId] };

    updatePickups(world);

    expect(health[playerId].current).toBe(3);
  });

  it("is not collected by a non-player entity", () => {
    const enemyId = world.createEntity();
    const coinId = world.createEntity();
    pickup[coinId] = { kind: "coin", value: 10 };
    pickupTag[coinId] = true;
    collisionEvents[coinId] = { collidingWith: [enemyId] };

    const events = updatePickups(world);

    expect(events).toEqual([]);
    expect(pickup[coinId]).toBeDefined();
  });

  it("does nothing when the pickup has no collision events", () => {
    makePlayer();
    const coinId = world.createEntity();
    pickup[coinId] = { kind: "coin", value: 10 };
    pickupTag[coinId] = true;

    const events = updatePickups(world);

    expect(events).toEqual([]);
    expect(pickup[coinId]).toBeDefined();
  });
});

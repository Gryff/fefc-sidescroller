import { beforeEach, describe, expect, it } from "vitest";
import { World } from "../ecs/world";

let world = new World(3200);
let { collider, position } = world.stores;

describe("World.query", () => {
  beforeEach(() => {
    world = new World(3200);
    ({ collider, position } = world.stores);
  });

  it("returns entities with a single component", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    expect(world.query("position")).toContain(id);
  });

  it("returns entities matching all keys", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    collider[id] = {
      width: 10,
      height: 10,
      offsetX: 0,
      offsetY: 0,
      layer: 1,
      mask: 1,
    };
    expect(world.query("position", "collider")).toContain(id);
  });

  it("excludes entities missing a component", () => {
    const id = world.createEntity();
    position[id] = { x: 0, y: 0 };
    expect(world.query("position", "collider")).not.toContain(id);
  });

  it("returns empty array when no entities match", () => {
    expect(world.query("position")).toEqual([]);
  });
});

describe("World", () => {
  it("destroys only the given entity, in every store", () => {
    const world = new World(3200);
    const ids = [world.createEntity(), world.createEntity()];
    expect(ids).toEqual([0, 1]);
    for (const store of Object.values(world.stores)) {
      for (const id of ids) (store as Record<number, unknown>)[id] = true;
    }

    world.destroyEntity(0);

    for (const store of Object.values(world.stores)) {
      expect(Object.keys(store)).toEqual(["1"]);
    }
  });

  it("shares nothing with another World", () => {
    const used = new World(3200);
    used.stores.position[used.createEntity()] = { x: 0, y: 0 };
    used.projectilePool.push(used.createEntity());

    const fresh = new World(5000);

    expect(fresh.width).toBe(5000);
    expect(fresh.createEntity()).toBe(0);
    expect(fresh.query("position")).toEqual([]);
    expect(fresh.projectilePool).toEqual([]);
  });
});

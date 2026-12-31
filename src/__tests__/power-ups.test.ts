import { beforeEach, describe, expect, it } from "vitest";
import { PLAYER, POWER_UPS, PROJECTILE } from "../config";
import type { PowerUpKind, Sprite } from "../components/components";
import { World } from "../ecs/world";
import { updateHealthDamage } from "../systems/health-damage";
import { updatePickups } from "../systems/pickups";
import { updatePlayerInput } from "../systems/player-input";
import { updatePowerUps } from "../systems/power-ups";
import { spawnProjectile } from "../systems/projectile";

let world: World;
let player: number;
const template = { image: { complete: true } } as Sprite[number];

beforeEach(() => {
  world = new World(3200);
  const { grounded, input, playerTag, position, velocity } = world.stores;
  player = world.createEntity();
  playerTag[player] = true;
  position[player] = { x: 100, y: 0 };
  velocity[player] = { x: 0, y: 0 };
  input[player] = { left: false, right: true, up: false, fire: false };
  grounded[player] = true;
});

function take(kind: PowerUpKind, seconds: number) {
  const { collisionEvents, pickup } = world.stores;
  const id = world.createEntity();
  pickup[id] = { kind, value: seconds };
  collisionEvents[id] = { collidingWith: [player] };
  return updatePickups(world);
}

const active = () => world.stores.powerUps[player] ?? {};

function runningSpeed(): number {
  updatePlayerInput(world, {
    facingRight: true,
    isMoving: false,
    isAttacking: false,
    attackTimer: 0,
  });
  return world.stores.velocity[player].x;
}

function shotDamage(): number {
  spawnProjectile(world, template, true);
  return world.stores.projectile[
    Math.max(...Object.keys(world.stores.projectile).map(Number))
  ].damage;
}

describe("a power-up", () => {
  it.each(["speed", "damage"] as const)("%s lasts for its value in seconds", (kind) => {
    expect(take(kind, 5)).toEqual([{ type: "pickup", kind, value: 5 }]);
    expect(active()).toEqual({ [kind]: { remaining: 5000, duration: 5000 } });

    updatePowerUps(world, 4999);
    expect(active()[kind]?.remaining).toBe(1);
    updatePowerUps(world, 1);
    expect(active()).toEqual({});
  });

  it("starts its time again when taken twice, without a stronger effect", () => {
    take("speed", 5);
    take("damage", 5);
    const once = [runningSpeed(), shotDamage()];
    updatePowerUps(world, 3000);

    take("speed", 5);
    take("damage", 5);

    expect(active().speed?.remaining).toBe(5000);
    expect(active().damage?.remaining).toBe(5000);
    expect([runningSpeed(), shotDamage()]).toEqual(once);
  });

  it("runs separately from the other kind", () => {
    take("speed", 5);
    updatePowerUps(world, 3000);
    take("damage", 5);
    updatePowerUps(world, 2000);
    expect(active()).toEqual({ damage: { remaining: 3000, duration: 5000 } });
  });
});

describe("speed", () => {
  it("makes the player faster both ways, until it ends", () => {
    const { input } = world.stores;
    const fast = PLAYER.speed * POWER_UPS.speedMultiplier;
    expect(runningSpeed()).toBe(PLAYER.speed);
    take("speed", 1);
    expect(runningSpeed()).toBe(fast);
    input[player] = { ...input[player], left: true, right: false };
    expect(runningSpeed()).toBe(-fast);
    updatePowerUps(world, 1000);
    expect(runningSpeed()).toBe(-PLAYER.speed);
  });

  it("does not end in mid-air, unlike damage", () => {
    const { grounded } = world.stores;
    take("speed", 1);
    take("damage", 1);
    delete grounded[player];
    updatePowerUps(world, 5000);
    expect(active()).toEqual({ speed: { remaining: 0, duration: 1000 } });

    grounded[player] = true;
    updatePowerUps(world, 16);
    expect(active()).toEqual({});
  });
});

describe("damage", () => {
  it("belongs to shots fired while it is active, also after it ends", () => {
    const { collisionEvents, enemyTag, health, projectile } = world.stores;
    expect(shotDamage()).toBe(PROJECTILE.damage);
    take("damage", 1);
    expect(shotDamage()).toBe(PROJECTILE.damage * POWER_UPS.damageMultiplier);
    updatePowerUps(world, 1000);

    const enemy = world.createEntity();
    enemyTag[enemy] = true;
    health[enemy] = { current: 10, max: 10 };
    for (const id in projectile) collisionEvents[id] = { collidingWith: [enemy] };
    updateHealthDamage(world);
    expect(health[enemy].current).toBe(
      10 - PROJECTILE.damage * (1 + POWER_UPS.damageMultiplier),
    );
    expect(shotDamage()).toBe(PROJECTILE.damage);
  });

  it("gives a pooled shot back its normal damage", () => {
    take("damage", 1);
    spawnProjectile(world, template, true);
    const [shot] = Object.keys(world.stores.projectile).map(Number);
    world.projectilePool.push(shot);
    updatePowerUps(world, 1000);
    spawnProjectile(world, template, true);
    expect(world.stores.projectile[shot].damage).toBe(PROJECTILE.damage);
  });
});

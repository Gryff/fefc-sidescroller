import { beforeEach, describe, expect, it } from "vitest";
import { updateHealthDamage } from "../systems/health-damage";
import { resetStores } from "../ecs/stores";
import {
  bossTag,
  collider,
  collisionEvents,
  createEntity,
  damage,
  enemyTag,
  health,
  invulnerable,
  playerTag,
  projectile,
  projectilePool,
} from "../ecs/stores";
import {
  COLLIDER_SIZE,
  COLLISION_LAYER,
  COLLISION_MASK,
  INVULNERABILITY,
} from "../config";

describe("updateHealthDamage", () => {
  beforeEach(() => {
    resetStores();
  });

  describe("projectile → enemy damage", () => {
    it("decrements enemy health when hit by projectile", () => {
      const enemyId = createEntity();
      enemyTag[enemyId] = true;
      health[enemyId] = { current: 2, max: 2 };

      const projId = createEntity();
      projectile[projId] = { active: true };
      collisionEvents[projId] = { collidingWith: [enemyId] };

      updateHealthDamage();

      expect(health[enemyId].current).toBe(1);
    });

    it("destroys enemy when health reaches 0", () => {
      const enemyId = createEntity();
      enemyTag[enemyId] = true;
      health[enemyId] = { current: 1, max: 1 };

      const projId = createEntity();
      projectile[projId] = { active: true };
      collisionEvents[projId] = { collidingWith: [enemyId] };

      updateHealthDamage();

      expect(health[enemyId]).toBeUndefined();
      expect(enemyTag[enemyId]).toBeUndefined();
    });

    it("does not crash when enemy has no health component", () => {
      const enemyId = createEntity();
      enemyTag[enemyId] = true;

      const projId = createEntity();
      projectile[projId] = { active: true };
      collisionEvents[projId] = { collidingWith: [enemyId] };

      expect(() => updateHealthDamage()).not.toThrow();
    });

    it("deactivates the projectile after it hits an enemy", () => {
      const enemyId = createEntity();
      enemyTag[enemyId] = true;
      health[enemyId] = { current: 2, max: 2 };

      const projId = createEntity();
      projectile[projId] = { active: true };
      collider[projId] = {
        ...COLLIDER_SIZE.PROJECTILE,
        layer: COLLISION_LAYER.PROJECTILE,
        mask: COLLISION_MASK.PROJECTILE,
      };
      collisionEvents[projId] = { collidingWith: [enemyId] };

      updateHealthDamage();

      expect(health[enemyId].current).toBe(1);
      expect(projectile[projId].active).toBe(false);
      expect(collider[projId]).toBeUndefined();
      expect(projectilePool).toContain(projId);
    });

    it("does not carry through to a second enemy after a kill (regression)", () => {
      // Regression: when a projectile killed an enemy, destroyEntity removed
      // the enemyTag, which the separate projectile-hits system needed to see
      // in order to deactivate the projectile. The projectile would then
      // continue and damage the next enemy in its collision list.
      const killedId = createEntity();
      enemyTag[killedId] = true;
      health[killedId] = { current: 1, max: 1 };

      const survivorId = createEntity();
      enemyTag[survivorId] = true;
      health[survivorId] = { current: 2, max: 2 };

      const projId = createEntity();
      projectile[projId] = { active: true };
      collider[projId] = {
        ...COLLIDER_SIZE.PROJECTILE,
        layer: COLLISION_LAYER.PROJECTILE,
        mask: COLLISION_MASK.PROJECTILE,
      };
      collisionEvents[projId] = { collidingWith: [killedId, survivorId] };

      updateHealthDamage();

      expect(health[killedId]).toBeUndefined();
      expect(health[survivorId].current).toBe(2);
      expect(projectile[projId].active).toBe(false);
    });

    it("does not deal damage from inactive projectile", () => {
      const enemyId = createEntity();
      enemyTag[enemyId] = true;
      health[enemyId] = { current: 2, max: 2 };

      const projId = createEntity();
      projectile[projId] = { active: false };
      collisionEvents[projId] = { collidingWith: [enemyId] };

      updateHealthDamage();

      expect(health[enemyId].current).toBe(2);
    });
  });

  describe("contact → player damage (via damage component)", () => {
    it("decrements player health by dealer's damage amount on contact", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 3, max: 3 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };

      const events = updateHealthDamage();

      expect(health[playerId].current).toBe(2);
      expect(events).toEqual([{ type: "hit", target: "player", died: false }]);
    });

    it("uses the damage amount when > 1", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 5, max: 5 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 3 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };

      updateHealthDamage();

      expect(health[playerId].current).toBe(2);
    });

    it("reports the player's death when player health reaches 0", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 1, max: 3 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };

      const events = updateHealthDamage();

      expect(events).toEqual([{ type: "hit", target: "player", died: true }]);
    });

    it("damages the player on contact with an obstacle (no enemyTag)", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 3, max: 3 };

      const spikeId = createEntity();
      damage[spikeId] = { amount: 1 };
      collider[spikeId] = {
        width: 60,
        height: 33,
        offsetX: 0,
        offsetY: 15,
        layer: COLLISION_LAYER.OBSTACLE,
        mask: COLLISION_MASK.OBSTACLE,
      };
      collisionEvents[spikeId] = { collidingWith: [playerId] };

      updateHealthDamage();

      expect(health[playerId].current).toBe(2);
      // The obstacle is indestructible: nothing about it changes.
      expect(damage[spikeId]).toEqual({ amount: 1 });
      expect(collider[spikeId]).toBeDefined();
    });

    it("does not deal damage from an entity without a damage component", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 3, max: 3 };

      const taglessEnemyId = createEntity();
      enemyTag[taglessEnemyId] = true;
      // No damage component.

      collisionEvents[taglessEnemyId] = { collidingWith: [playerId] };

      updateHealthDamage();

      expect(health[playerId].current).toBe(3);
    });

    it("does not deal damage when dealer collides with a non-player", () => {
      const otherId = createEntity();
      health[otherId] = { current: 3, max: 3 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [otherId] };

      updateHealthDamage();

      expect(health[otherId].current).toBe(3);
    });

    it("does not deal damage when no collision events", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 3, max: 3 };

      const events = updateHealthDamage();

      expect(health[playerId].current).toBe(3);
      expect(events).toEqual([]);
    });
  });

  describe("contact damage invulnerability (i-frames)", () => {
    it("grants invulnerability after a non-fatal hit", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 3, max: 3 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };

      updateHealthDamage();

      expect(invulnerable[playerId]).toEqual({
        remaining: INVULNERABILITY.durationMs,
      });
    });

    it("ignores contact damage while invulnerable", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 3, max: 3 };
      invulnerable[playerId] = { remaining: 500 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };

      updateHealthDamage();

      // No damage taken and the existing timer is untouched.
      expect(health[playerId].current).toBe(3);
      expect(invulnerable[playerId]).toEqual({ remaining: 500 });
    });

    it("lands only one hit when overlap persists across frames", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 5, max: 5 };

      const spikeId = createEntity();
      damage[spikeId] = { amount: 1 };

      // A sustained overlap re-supplies the same collision event each frame.
      for (let frame = 0; frame < 10; frame++) {
        collisionEvents[spikeId] = { collidingWith: [playerId] };
        updateHealthDamage();
      }

      // Only the first frame should have dealt damage; the rest are blocked
      // by the i-frame window (which is not decremented in this system).
      expect(health[playerId].current).toBe(4);
    });

    it("only one dealer connects when several overlap in the same frame", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 5, max: 5 };

      const spikeA = createEntity();
      damage[spikeA] = { amount: 1 };
      collisionEvents[spikeA] = { collidingWith: [playerId] };

      const spikeB = createEntity();
      damage[spikeB] = { amount: 1 };
      collisionEvents[spikeB] = { collidingWith: [playerId] };

      updateHealthDamage();

      expect(health[playerId].current).toBe(4);
    });

    it("does not grant i-frames when the hit is fatal", () => {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current: 1, max: 3 };

      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };

      const events = updateHealthDamage();

      expect(events).toEqual([{ type: "hit", target: "player", died: true }]);
      expect(invulnerable[playerId]).toBeUndefined();
    });
  });

  function hitEnemy(current: number, isBoss: boolean): void {
    const enemyId = createEntity();
    enemyTag[enemyId] = true;
    if (isBoss) bossTag[enemyId] = true;
    health[enemyId] = { current, max: 10 };
    const projId = createEntity();
    projectile[projId] = { active: true };
    collisionEvents[projId] = { collidingWith: [enemyId] };
  }

  describe("hit events", () => {
    function touchPlayer(current: number): number {
      const playerId = createEntity();
      playerTag[playerId] = true;
      health[playerId] = { current, max: 5 };
      const dealerId = createEntity();
      damage[dealerId] = { amount: 1 };
      collisionEvents[dealerId] = { collidingWith: [playerId] };
      return playerId;
    }

    it.each([
      [2, false],
      [1, true],
    ])("reports a walker hit at %i health, died=%s", (current, died) => {
      hitEnemy(current, false);
      expect(updateHealthDamage()).toEqual([
        { type: "hit", target: "walker", died },
      ]);
    });

    it.each([
      [2, false],
      [1, true],
    ])("reports a boss hit at %i health, died=%s", (current, died) => {
      hitEnemy(current, true);
      expect(updateHealthDamage()).toEqual([
        { type: "hit", target: "boss", died },
      ]);
    });

    it.each([
      [2, false],
      [1, true],
    ])("reports a player hit at %i health, died=%s", (current, died) => {
      touchPlayer(current);
      expect(updateHealthDamage()).toEqual([
        { type: "hit", target: "player", died },
      ]);
    });

    it("reports no player hit during i-frames", () => {
      invulnerable[touchPlayer(3)] = { remaining: 500 };
      expect(updateHealthDamage()).toEqual([]);
    });

    it("reports nothing without a collision", () => {
      expect(updateHealthDamage()).toEqual([]);
    });

    it("reports both deaths, the boss first, when both die in one call", () => {
      touchPlayer(1);
      hitEnemy(1, true);
      expect(updateHealthDamage()).toEqual([
        { type: "hit", target: "boss", died: true },
        { type: "hit", target: "player", died: true },
      ]);
    });

    // Both projectiles overlap the enemy on the same tick.
    function hitEnemyTwice(current: number): number[] {
      const enemyId = createEntity();
      enemyTag[enemyId] = true;
      health[enemyId] = { current, max: 10 };
      return [0, 1].map(() => {
        const projId = createEntity();
        projectile[projId] = { active: true };
        collisionEvents[projId] = { collidingWith: [enemyId] };
        return projId;
      });
    }

    it("counts both projectiles when the enemy survives the first", () => {
      const shots = hitEnemyTwice(2);
      expect(updateHealthDamage()).toEqual([
        { type: "hit", target: "walker", died: false },
        { type: "hit", target: "walker", died: true },
      ]);
      expect(shots.map((id) => projectile[id].active)).toEqual([false, false]);
    });

    it("lets the second projectile fly on when the first one kills", () => {
      const shots = hitEnemyTwice(1);
      expect(updateHealthDamage()).toEqual([
        { type: "hit", target: "walker", died: true },
      ]);
      expect(shots.map((id) => projectile[id].active)).toEqual([false, true]);
    });
  });
});

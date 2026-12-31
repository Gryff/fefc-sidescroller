import { INVULNERABILITY } from "../config";
import type { World } from "../ecs/world";
import type { GameEvent } from "../game-events";

// Projectile hits come before contact hits.
export function updateHealthDamage(world: World): GameEvent[] {
  const {
    bossTag,
    collider,
    collisionEvents,
    damage,
    enemyTag,
    health,
    invulnerable,
    playerTag,
    projectile,
  } = world.stores;
  const events: GameEvent[] = [];

  // Projectile → enemy damage
  const projectiles = world.query("projectile", "collisionEvents");
  for (const projId of projectiles) {
    if (!projectile[projId].active) continue;

    for (const otherId of collisionEvents[projId].collidingWith) {
      if (!(otherId in enemyTag)) continue;

      // Read the tag first: destroyEntity clears it.
      const target = otherId in bossTag ? "boss" : "walker";
      let died = false;
      if (otherId in health) {
        health[otherId].current -= projectile[projId].damage;
        if (health[otherId].current <= 0) {
          died = true;
          world.destroyEntity(otherId);
        }
      }
      events.push({ type: "hit", target, died });

      delete collider[projId];
      projectile[projId].active = false;
      world.projectilePool.push(projId);
      break;
    }
  }

  // Contact → player damage (driven by `damage` component)
  const dealers = world.query("damage", "collisionEvents");
  for (const dealerId of dealers) {
    for (const otherId of collisionEvents[dealerId].collidingWith) {
      if (!(otherId in playerTag)) continue;
      if (!(otherId in health)) continue;
      // Immune during the post-hit window — ignore contact entirely.
      if (otherId in invulnerable) continue;

      health[otherId].current -= damage[dealerId].amount;
      const died = health[otherId].current <= 0;
      events.push({ type: "hit", target: "player", died });
      if (!died) {
        // Grant i-frames so a sustained overlap only lands one hit.
        invulnerable[otherId] = { remaining: INVULNERABILITY.durationMs };
      }
    }
  }

  return events;
}

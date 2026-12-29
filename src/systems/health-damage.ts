import { INVULNERABILITY } from "../config";
import { entitiesWith } from "../ecs/query";
import {
  bossTag,
  collider,
  collisionEvents,
  damage,
  destroyEntity,
  enemyTag,
  health,
  invulnerable,
  playerTag,
  projectile,
  projectilePool,
} from "../ecs/stores";

export function updateHealthDamage(): {
  playerDied: boolean;
  bossDied: boolean;
  enemyHit: boolean; // a walker, killed or not
  bossHit: boolean;
  playerHit: boolean;
} {
  // Projectile → enemy damage
  let bossDied = false;
  let enemyHit = false;
  let bossHit = false;
  const projectiles = entitiesWith("projectile", "collisionEvents");
  for (const projId of projectiles) {
    if (!projectile[projId].active) continue;

    const events = collisionEvents[projId];
    for (const otherId of events.collidingWith) {
      if (!(otherId in enemyTag)) continue;

      // Read the tag first: destroyEntity clears it.
      const isBoss = otherId in bossTag;
      if (isBoss) bossHit = true;
      else enemyHit = true;

      if (otherId in health) {
        health[otherId].current -= 1;
        if (health[otherId].current <= 0) {
          if (isBoss) bossDied = true;
          destroyEntity(otherId);
        }
      }

      delete collider[projId];
      projectile[projId].active = false;
      projectilePool.push(projId);
      break;
    }
  }

  // Contact → player damage (driven by `damage` component)
  let playerDied = false;
  let playerHit = false;
  const dealers = entitiesWith("damage", "collisionEvents");
  for (const dealerId of dealers) {
    const events = collisionEvents[dealerId];
    for (const otherId of events.collidingWith) {
      if (!(otherId in playerTag)) continue;
      if (!(otherId in health)) continue;
      // Immune during the post-hit window — ignore contact entirely.
      if (otherId in invulnerable) continue;

      health[otherId].current -= damage[dealerId].amount;
      playerHit = true;
      if (health[otherId].current <= 0) {
        playerDied = true;
      } else {
        // Grant i-frames so a sustained overlap only lands one hit.
        invulnerable[otherId] = { remaining: INVULNERABILITY.durationMs };
      }
    }
  }

  return { playerDied, bossDied, enemyHit, bossHit, playerHit };
}

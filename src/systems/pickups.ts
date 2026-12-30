import { entitiesWith } from "../ecs/query";
import {
  collisionEvents,
  destroyEntity,
  health,
  pickup,
  playerTag,
} from "../ecs/stores";

// Player → pickup collection. Mirrors the projectile → enemy block in
// updateHealthDamage: scan entities carrying a pickup that registered a
// collision, and if the player is among them, apply the effect and destroy it.
// Returns the score gained this tick so the game loop can fold it into state,
// and what was collected so it can play the sounds.
export function updatePickups(): {
  scoreDelta: number;
  coinCollected: boolean;
  healthCollected: boolean;
} {
  let scoreDelta = 0;
  let coinCollected = false;
  let healthCollected = false;

  const pickups = entitiesWith("pickup", "collisionEvents");
  for (const pickupId of pickups) {
    const events = collisionEvents[pickupId];
    for (const otherId of events.collidingWith) {
      if (!(otherId in playerTag)) continue;

      const data = pickup[pickupId];
      if (data.kind === "coin") {
        scoreDelta += data.value;
        coinCollected = true;
      } else if (data.kind === "health" && otherId in health) {
        const h = health[otherId];
        h.current = Math.min(h.max, h.current + data.value);
        healthCollected = true;
      }

      destroyEntity(pickupId);
      break;
    }
  }

  return { scoreDelta, coinCollected, healthCollected };
}

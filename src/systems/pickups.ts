import { entitiesWith } from "../ecs/query";
import {
  collisionEvents,
  destroyEntity,
  health,
  pickup,
  playerTag,
} from "../ecs/stores";
import type { GameEvent } from "../game-events";

// Player → pickup collection. Mirrors the projectile → enemy block in
// updateHealthDamage: scan entities carrying a pickup that registered a
// collision, and if the player is among them, apply the effect and destroy it.
export function updatePickups(): GameEvent[] {
  const events: GameEvent[] = [];

  const pickups = entitiesWith("pickup", "collisionEvents");
  for (const pickupId of pickups) {
    for (const otherId of collisionEvents[pickupId].collidingWith) {
      if (!(otherId in playerTag)) continue;

      const { kind, value } = pickup[pickupId];
      if (kind === "coin") {
        events.push({ type: "pickup", kind, value });
      } else if (kind === "health" && otherId in health) {
        const h = health[otherId];
        h.current = Math.min(h.max, h.current + value);
        events.push({ type: "pickup", kind, value });
      }

      destroyEntity(pickupId);
      break;
    }
  }

  return events;
}

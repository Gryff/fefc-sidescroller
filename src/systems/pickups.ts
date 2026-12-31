import type { World } from "../ecs/world";
import type { GameEvent } from "../game-events";

// Player → pickup collection. Mirrors the projectile → enemy block in
// updateHealthDamage: scan entities carrying a pickup that registered a
// collision, and if the player is among them, apply the effect and destroy it.
export function updatePickups(world: World): GameEvent[] {
  const { collisionEvents, health, pickup, playerTag, powerUps } = world.stores;
  const events: GameEvent[] = [];

  const pickups = world.query("pickup", "collisionEvents");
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
      } else if (kind === "speed" || kind === "damage") {
        // A second one starts the time again and does not add to the effect.
        const duration = value * 1000;
        powerUps[otherId] ??= {};
        powerUps[otherId][kind] = { remaining: duration, duration };
        events.push({ type: "pickup", kind, value });
      }

      world.destroyEntity(pickupId);
      break;
    }
  }

  return events;
}

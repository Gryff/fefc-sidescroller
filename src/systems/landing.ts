import { LANDING } from "../config";
import { entitiesWith } from "../ecs/query";
import { airborne, grounded } from "../ecs/stores";

// Returns true on the tick the player lands. Run after resolveWorldGround, when
// `grounded` is final. Counts air time because `grounded` alone also changes
// just after a spawn, and on a platform after a tick with a zero delta.
export function updateLanding(delta: number): boolean {
  const [playerEntityId] = entitiesWith("playerTag");
  if (playerEntityId === undefined) return false;

  if (!(playerEntityId in grounded)) {
    airborne[playerEntityId] ??= { ms: 0 };
    airborne[playerEntityId].ms += delta;
    return false;
  }
  const landed =
    playerEntityId in airborne &&
    airborne[playerEntityId].ms >= LANDING.minAirMs;
  delete airborne[playerEntityId];
  return landed;
}

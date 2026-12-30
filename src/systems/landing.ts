import { LANDING } from "../config";
import { entitiesWith } from "../ecs/query";
import { grounded } from "../ecs/stores";
import type { PlayerState } from "../types";

// Returns true on the tick the player lands. Run after resolveWorldGround, when
// `grounded` is final. Counts air time because `grounded` alone also changes
// just after a spawn, and on a platform after a tick with a zero delta.
export function updateLanding(player: PlayerState, delta: number): boolean {
  const [playerEntityId] = entitiesWith("playerTag");
  if (playerEntityId === undefined) return false;

  if (!(playerEntityId in grounded)) {
    player.airMs += delta;
    return false;
  }
  const landed = player.airMs >= LANDING.minAirMs;
  player.airMs = 0;
  return landed;
}

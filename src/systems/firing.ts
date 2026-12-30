import type { Sprite } from "../components/components";
import { entitiesWith } from "../ecs/query";
import { input } from "../ecs/stores";
import type { GameEvent } from "../game-events";
import type { PlayerState } from "../types";
import { spawnProjectile } from "./projectile";

// Consumes the fire intent, so each press or key repeat fires at most once.
export function updateFiring(
  player: PlayerState,
  template: Sprite[number],
): GameEvent[] {
  const [playerEntityId] = entitiesWith("playerTag", "input");
  if (playerEntityId === undefined || !input[playerEntityId].fire) return [];

  input[playerEntityId].fire = false;
  player.isAttacking = true;
  player.attackTimer = 0;
  return spawnProjectile(template, player.facingRight) ? [{ type: "shot" }] : [];
}

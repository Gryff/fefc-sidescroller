import type { Sprite } from "../components/components";
import type { World } from "../ecs/world";
import type { GameEvent } from "../game-events";
import type { PlayerState } from "../types";
import { spawnProjectile } from "./projectile";

// Consumes the fire intent, so each press or key repeat fires at most once.
export function updateFiring(
  world: World,
  player: PlayerState,
  template: Sprite[number],
): GameEvent[] {
  const { input } = world.stores;
  const [playerEntityId] = world.query("playerTag", "input");
  if (playerEntityId === undefined || !input[playerEntityId].fire) return [];

  input[playerEntityId].fire = false;
  player.isAttacking = true;
  player.attackTimer = 0;
  return spawnProjectile(world, template, player.facingRight)
    ? [{ type: "shot" }]
    : [];
}

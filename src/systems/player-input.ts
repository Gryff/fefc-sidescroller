import { PLAYER, POWER_UPS } from "../config";
import type { World } from "../ecs/world";
import type { PlayerState } from "../types";

export function updatePlayerInput(
  world: World,
  playerState: PlayerState,
): void {
  const { input, powerUps, velocity } = world.stores;
  const [playerEntityId] = world.query("playerTag", "velocity", "input");
  if (playerEntityId === undefined) return;

  const speed = powerUps[playerEntityId]?.speed
    ? PLAYER.speed * POWER_UPS.speedMultiplier
    : PLAYER.speed;
  playerState.isMoving = false;
  let vx = 0;
  if (input[playerEntityId].left) {
    vx -= speed;
    playerState.facingRight = false;
    playerState.isMoving = true;
  }
  if (input[playerEntityId].right) {
    vx += speed;
    playerState.facingRight = true;
    playerState.isMoving = true;
  }
  velocity[playerEntityId].x = vx;
}

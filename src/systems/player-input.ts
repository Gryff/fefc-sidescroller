import { PLAYER } from "../config";
import type { World } from "../ecs/world";
import type { PlayerState } from "../types";

export function updatePlayerInput(
  world: World,
  playerState: PlayerState,
): void {
  const { input, velocity } = world.stores;
  const [playerEntityId] = world.query("playerTag", "velocity", "input");
  if (playerEntityId === undefined) return;

  playerState.isMoving = false;
  let vx = 0;
  if (input[playerEntityId].left) {
    vx -= PLAYER.speed;
    playerState.facingRight = false;
    playerState.isMoving = true;
  }
  if (input[playerEntityId].right) {
    vx += PLAYER.speed;
    playerState.facingRight = true;
    playerState.isMoving = true;
  }
  velocity[playerEntityId].x = vx;
}

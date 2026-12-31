import { CHARACTER_ANIMATIONS } from "../config";
import type { World } from "../ecs/world";
import type { PlayerState } from "../types";
import { setAnimation } from "./sprite-animation";

const ATTACK_DURATION =
  CHARACTER_ANIMATIONS.attack.frameCount *
  CHARACTER_ANIMATIONS.attack.frameDuration;

export function updatePlayerAnimation(
  world: World,
  playerState: PlayerState,
  delta: number,
): void {
  const { grounded, powerUps, sprite, velocity } = world.stores;
  const [playerEntityId] = world.query("playerTag", "sprite", "velocity");
  if (playerEntityId === undefined) return;

  const s = sprite[playerEntityId];
  const vy = velocity[playerEntityId].y;
  const onGround = playerEntityId in grounded;

  // Tick attack timer
  if (playerState.isAttacking) {
    playerState.attackTimer += delta;
    if (playerState.attackTimer >= ATTACK_DURATION) {
      playerState.isAttacking = false;
      playerState.attackTimer = 0;
    }
  }

  // For animated sprites, use named animations
  if (s.animations) {
    let animName: string;
    if (playerState.isAttacking) {
      animName = "attack";
    } else if (!onGround && vy < 0) {
      animName = "jump";
    } else if (!onGround && vy >= 0) {
      animName = "fall";
    } else if (playerState.isMoving) {
      animName = powerUps[playerEntityId]?.speed ? "run" : "walk";
    } else {
      animName = "idle";
    }

    setAnimation(world, playerEntityId, animName);
    s.flipX = playerState.facingRight;
    return;
  }

  // Legacy single-row sprites
  if (playerState.isMoving) {
    s.currentFrame = playerState.facingRight ? 2 : 1;
  } else {
    s.currentFrame = 0;
  }
}

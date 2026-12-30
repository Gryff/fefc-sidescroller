import type { PlayerState } from "../types";
import { updateLanding } from "./landing";
import { resolveWorldGround, updatePhysics } from "./physics";
import { updatePlatformCollision } from "./platform-collision";

// Target frame duration for 60fps. dt=1.0 at 60fps, 0.5 at 120fps, 2.0 at 30fps.
const TARGET_FRAME_MS = 1000 / 60;

// One movement step. The order matters: platforms clear `grounded`, the world
// ground sets it again, and landing reads the final value.
export function updateMovement(
  player: PlayerState,
  delta: number,
): { playerJumped: boolean; playerLanded: boolean } {
  const { playerJumped } = updatePhysics(delta / TARGET_FRAME_MS);
  updatePlatformCollision();
  resolveWorldGround();
  const playerLanded = updateLanding(player, delta);
  return { playerJumped, playerLanded };
}

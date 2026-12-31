import type { World } from "../ecs/world";
import type { GameEvent } from "../game-events";
import { updateLanding } from "./landing";
import { resolveWorldGround, updatePhysics } from "./physics";
import { updatePlatformCollision } from "./platform-collision";

// Target frame duration for 60fps. dt=1.0 at 60fps, 0.5 at 120fps, 2.0 at 30fps.
const TARGET_FRAME_MS = 1000 / 60;

// One movement step. The order matters: platforms clear `grounded`, the world
// ground sets it again, and landing reads the final value.
export function updateMovement(world: World, delta: number): GameEvent[] {
  const events: GameEvent[] = [];
  const { playerJumped } = updatePhysics(world, delta / TARGET_FRAME_MS);
  if (playerJumped) events.push({ type: "jump" });
  updatePlatformCollision(world);
  resolveWorldGround(world);
  if (updateLanding(world, delta)) events.push({ type: "land" });
  return events;
}

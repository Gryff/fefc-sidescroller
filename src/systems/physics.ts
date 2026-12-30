import { PHYSICS, PLAYER } from "../config";
import type { World } from "../ecs/world";

export function updatePhysics(
  world: World,
  dt: number,
): { playerJumped: boolean } {
  const { flying, grounded, input, position, velocity } = world.stores;
  // Jump impulse (player-specific, reads grounded from previous frame)
  let playerJumped = false;
  const [playerEntityId] = world.query("playerTag", "velocity", "input");
  if (
    playerEntityId !== undefined &&
    input[playerEntityId].up &&
    playerEntityId in grounded
  ) {
    velocity[playerEntityId].y = PLAYER.jumpStrength;
    delete grounded[playerEntityId];
    playerJumped = true;
  }

  // Gravity + integrate for every entity with position + velocity.
  for (const id of world.query("position", "velocity")) {
    if (!(id in flying)) {
      velocity[id].y += PHYSICS.gravity * dt;
    }
    position[id].x += velocity[id].x * dt;
    position[id].y += velocity[id].y * dt;
  }

  return { playerJumped };
}

// Runs after platform-collision so world ground can re-assert grounded for
// entities that cleared their flag during platform resolution. Applies to
// every non-flying velocity-bearing entity so walkers (and anything else
// subject to gravity) rest on the world floor, not just the player.
export function resolveWorldGround(world: World): void {
  const { flying, grounded, position, velocity } = world.stores;
  for (const id of world.query("position", "velocity")) {
    if (id in flying) continue;
    if (position[id].y >= 0) {
      position[id].y = 0;
      velocity[id].y = 0;
      grounded[id] = true;
    }
  }
}

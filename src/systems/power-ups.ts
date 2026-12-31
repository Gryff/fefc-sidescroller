import type { PowerUpKind } from "../components/components";
import type { World } from "../ecs/world";

export const POWER_UP_KINDS: readonly PowerUpKind[] = ["speed", "damage"];

// Counts down the active power-ups, in milliseconds. Run after the movement
// step, when `grounded` is final.
export function updatePowerUps(world: World, delta: number): void {
  const { grounded, powerUps } = world.stores;
  for (const id of world.query("powerUps")) {
    for (const kind of POWER_UP_KINDS) {
      const timer = powerUps[id][kind];
      if (!timer) continue;
      timer.remaining = Math.max(0, timer.remaining - delta);
      // Speed lasts until the player lands, so a jump never falls short of
      // where it was aimed.
      const midAir = kind === "speed" && !(id in grounded);
      if (timer.remaining === 0 && !midAir) delete powerUps[id][kind];
    }
  }
}

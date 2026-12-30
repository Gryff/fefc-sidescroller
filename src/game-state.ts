import type { World } from "./ecs/world";
import { isGameOver } from "./game-phase";
import { setAnimation } from "./systems/sprite-animation";
import type { GameOutcome, GameState } from "./types";

export function createGameState(world: World): GameState {
  return {
    world,
    player: {
      facingRight: false,
      isMoving: false,
      isAttacking: false,
      attackTimer: 0,
    },
    camera: { x: 0 },
    joystick: {
      touchId: null,
      active: false,
      dir: { left: false, right: false, up: false },
    },
    fireButton: {
      touchId: null,
      active: false,
    },
    phase: "playing",
    outcome: null,
    score: 0,
  };
}

export function endGame(state: GameState, outcome: GameOutcome): void {
  const { world } = state;
  state.phase = outcome;
  state.outcome = outcome;

  // Movement and firing keep running after the end, so a held key or a pending
  // shot must not carry over.
  const [playerEntityId] = world.query("playerTag", "input");
  if (playerEntityId === undefined) return;
  world.stores.input[playerEntityId] = {
    left: false,
    right: false,
    up: false,
    fire: false,
  };
  if (outcome === "lost") setAnimation(world, playerEntityId, "death");
}

// `buildWorld` builds the level again. The old World stays in place until the new
// one is ready, so a failure loses nothing. The phase changes synchronously, so a
// second call while the first is still building does nothing.
export async function restartGame(
  state: GameState,
  buildWorld: () => Promise<World>,
): Promise<void> {
  const outcome = state.phase;
  if (!isGameOver(outcome)) return;

  state.phase = "restarting";
  try {
    // Replaces the World and the nested objects, so nothing may hold on to the
    // old ones.
    Object.assign(state, createGameState(await buildWorld()));
  } catch (error) {
    console.error("Restart failed", error);
    state.phase = outcome;
  }
}

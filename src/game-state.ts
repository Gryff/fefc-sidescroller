import { WORLD } from "./config";
import { entitiesWith } from "./ecs/query";
import { input, resetStores } from "./ecs/stores";
import { isGameOver } from "./game-phase";
import { setAnimation } from "./systems/sprite-animation";
import type { GameOutcome, GameState } from "./types";

// Reads WORLD.width, so call it after the level has been spawned.
export function createGameState(): GameState {
  return {
    player: {
      facingRight: false,
      isMoving: false,
      isAttacking: false,
      attackTimer: 0,
      airMs: 0,
    },
    camera: { x: 0, worldWidth: WORLD.width },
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
    score: 0,
  };
}

export function endGame(state: GameState, outcome: GameOutcome): void {
  state.phase = outcome;

  // Movement keeps running after the end, so a held key must not keep the
  // player running or jumping.
  const [playerEntityId] = entitiesWith("playerTag", "input");
  if (playerEntityId === undefined) return;
  input[playerEntityId] = { left: false, right: false, up: false };
  if (outcome === "lost") setAnimation(playerEntityId, "death");
}

// `respawn` rebuilds the level's entities. The phase changes synchronously, so
// a second call while the first is still spawning does nothing.
export async function restartGame(
  state: GameState,
  respawn: () => Promise<void>,
): Promise<void> {
  const outcome = state.phase;
  if (!isGameOver(outcome)) return;

  state.phase = "restarting";
  resetStores();
  try {
    await respawn();
  } catch (error) {
    console.error("Restart failed", error);
    state.phase = outcome;
    return;
  }
  // Replaces the nested objects, so nothing may hold on to the old ones.
  Object.assign(state, createGameState());
}

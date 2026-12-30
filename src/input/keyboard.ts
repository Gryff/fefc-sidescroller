import { entitiesWith } from "../ecs/query";
import { input } from "../ecs/stores";
import { isGameOver } from "../game-phase";
import type { GameState } from "../types";

// Repeats are ignored so that a key held since before the end can't restart.
export function isRestartKey(code: string, repeat: boolean): boolean {
  return !repeat && (code === "Enter" || code === "NumpadEnter");
}

// Handlers must read nested state through `state`: a restart replaces it.
export function setupKeyboardInput(
  state: GameState,
  onFire: () => void,
  onRestart: () => void,
): void {
  window.addEventListener("keydown", (event) => {
    if (isGameOver(state.phase) && isRestartKey(event.code, event.repeat)) {
      onRestart();
      return;
    }
    if (state.phase !== "playing") return;

    const [playerEntityId] = entitiesWith("playerTag", "input");
    if (playerEntityId === undefined) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      input[playerEntityId].left = true;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      input[playerEntityId].right = true;
    }
    if (event.code === "ArrowUp" || event.code === "KeyW") {
      input[playerEntityId].up = true;
    }
    if (event.code === "Space") {
      state.player.isAttacking = true;
      state.player.attackTimer = 0;
      onFire();
    }
  });

  window.addEventListener("keyup", (event) => {
    const [playerEntityId] = entitiesWith("playerTag", "input");
    if (playerEntityId === undefined) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      input[playerEntityId].left = false;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      input[playerEntityId].right = false;
    }
    if (event.code === "ArrowUp" || event.code === "KeyW") {
      input[playerEntityId].up = false;
    }
  });
}

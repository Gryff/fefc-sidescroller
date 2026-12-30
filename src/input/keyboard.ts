import { isGameOver } from "../game-phase";
import type { GameState } from "../types";

// Repeats are ignored so that a key held since before the end can't restart.
export function isRestartKey(code: string, repeat: boolean): boolean {
  return !repeat && (code === "Enter" || code === "NumpadEnter");
}

// Handlers must read nested state, the World included, through `state`: a
// restart replaces it.
export function setupKeyboardInput(
  state: GameState,
  onRestart: () => void,
): void {
  window.addEventListener("keydown", (event) => {
    if (isGameOver(state.phase) && isRestartKey(event.code, event.repeat)) {
      onRestart();
      return;
    }
    if (state.phase !== "playing") return;

    const { world } = state;
    const { input } = world.stores;
    const [playerEntityId] = world.query("playerTag", "input");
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
      input[playerEntityId].fire = true;
    }
  });

  window.addEventListener("keyup", (event) => {
    const { world } = state;
    const { input } = world.stores;
    const [playerEntityId] = world.query("playerTag", "input");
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

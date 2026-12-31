import type { ScreenActions } from "../screen-actions";
import type { GamePhase, GameState } from "../types";

type KeyPress = Pick<
  KeyboardEvent,
  "code" | "key" | "repeat" | "ctrlKey" | "metaKey" | "altKey"
>;

// P goes by `key`, like M: it is a mnemonic and moves with the keyboard layout.
export function isPauseKey(event: KeyPress): boolean {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return false;
  return event.code === "Escape" || event.key === "p" || event.key === "P";
}

// The keys that do what a screen offers. Space only works on the start screen:
// on the others, a player still hammering the fire key would skip them. Repeats
// are ignored so that a key held since before the screen can't skip it.
export function isAdvanceKey(phase: GamePhase, event: KeyPress): boolean {
  if (event.repeat) return false;
  if (event.code === "Enter" || event.code === "NumpadEnter") return true;
  if (phase === "start") return event.code === "Space";
  return phase === "paused" && isPauseKey(event);
}

// Handlers must read nested state, the World included, through `state`: a
// new level replaces it.
export function setupKeyboardInput(
  state: GameState,
  actions: ScreenActions,
): void {
  // Keys down while a screen was up. Their repeats do nothing in play, so the
  // Space that starts the game does not also fire.
  const spent = new Set<string>();

  window.addEventListener("keydown", (event) => {
    if (state.phase !== "playing") {
      spent.add(event.code);
      if (isAdvanceKey(state.phase, event)) actions.advance();
      return;
    }
    if (!event.repeat) spent.delete(event.code);
    if (spent.has(event.code)) return;

    if (isPauseKey(event)) {
      actions.pause();
      return;
    }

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

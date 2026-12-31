import { FIRE_BUTTON, JOYSTICK } from "../config";
import type { World } from "../ecs/world";
import type { ScreenActions } from "../screen-actions";
import { currentScreen } from "../rendering/overlay";
import type { View } from "../rendering/view";
import type { GameState, JoystickState } from "../types";
import { pressButtonAt, toViewPoint } from "./screen-buttons";

export function detectTouchDevice(): boolean {
  return (
    "ontouchstart" in window ||
    (navigator.maxTouchPoints != null && navigator.maxTouchPoints > 0)
  );
}

export function applyJoystickInput(
  world: World,
  joystickState: JoystickState,
  isTouchDevice: boolean,
): void {
  if (!isTouchDevice || !joystickState.active) return;
  const [playerEntityId] = world.query("playerTag", "input");
  if (playerEntityId === undefined) return;
  const { input } = world.stores;
  input[playerEntityId].left = joystickState.dir.left;
  input[playerEntityId].right = joystickState.dir.right;
  input[playerEntityId].up = joystickState.dir.up;
}

// Handlers must read nested state, the World included, through `state`: a
// new level replaces it. The same goes for `view`, which changes when the window
// is resized.
export function setupTouchInput(
  canvas: HTMLCanvasElement,
  view: View,
  state: GameState,
  actions: ScreenActions,
): void {
  // Only new touches (changedTouches) count, not fingers already on the screen.
  canvas.addEventListener("touchstart", (event) => {
    const onScreen = currentScreen(state, true) !== null;
    // The finger that presses a button does nothing else: the controls only take
    // new touches.
    const pressed = Array.from(event.changedTouches).some((touch) =>
      pressButtonAt(toViewPoint(canvas, touch), view, state, actions, true),
    );
    if (pressed) event.preventDefault();
    if (pressed || onScreen) return;

    for (const touch of Array.from(event.changedTouches)) {
      const { x, y } = toViewPoint(canvas, touch);

      if (
        state.joystick.touchId === null &&
        x >= JOYSTICK.margin &&
        x <= JOYSTICK.margin + JOYSTICK.size &&
        y >= view.height - JOYSTICK.size - JOYSTICK.margin &&
        y <= view.height - JOYSTICK.margin
      ) {
        state.joystick.touchId = touch.identifier;
        state.joystick.active = true;
        state.joystick.dir = { left: false, right: false, up: false };
        event.preventDefault();
      }

      if (
        state.fireButton.touchId === null &&
        x >= view.width - FIRE_BUTTON.margin - FIRE_BUTTON.size &&
        x <= view.width - FIRE_BUTTON.margin &&
        y >= view.height - FIRE_BUTTON.size - FIRE_BUTTON.margin &&
        y <= view.height - FIRE_BUTTON.margin
      ) {
        state.fireButton.touchId = touch.identifier;
        state.fireButton.active = true;
        const { world } = state;
        const [playerEntityId] = world.query("playerTag", "input");
        if (playerEntityId !== undefined) {
          world.stores.input[playerEntityId].fire = true;
        }
        event.preventDefault();
      }
    }
  });

  canvas.addEventListener("touchmove", (event) => {
    if (!state.joystick.active || state.joystick.touchId === null) return;
    for (const touch of Array.from(event.touches)) {
      if (touch.identifier === state.joystick.touchId) {
        const { x, y } = toViewPoint(canvas, touch);
        const centerX = JOYSTICK.margin + JOYSTICK.size / 2;
        const centerY = view.height - JOYSTICK.margin - JOYSTICK.size / 2;
        const dx = x - centerX;
        const dy = y - centerY;
        const threshold = JOYSTICK.size * JOYSTICK.deadzone;
        state.joystick.dir.left = dx < -threshold;
        state.joystick.dir.right = dx > threshold;
        state.joystick.dir.up = dy < -threshold;
        event.preventDefault();
        break;
      }
    }
  });

  function handleTouchEnd(event: TouchEvent) {
    for (const touch of Array.from(event.changedTouches)) {
      if (state.joystick.active && touch.identifier === state.joystick.touchId) {
        state.joystick.dir = { left: false, right: false, up: false };
        // Stop the player now: an inactive joystick is no longer applied.
        applyJoystickInput(state.world, state.joystick, true);
        state.joystick.touchId = null;
        state.joystick.active = false;
        event.preventDefault();
      }
      if (state.fireButton.active && touch.identifier === state.fireButton.touchId) {
        state.fireButton.touchId = null;
        state.fireButton.active = false;
        event.preventDefault();
      }
    }
  }

  canvas.addEventListener("touchend", handleTouchEnd);
  canvas.addEventListener("touchcancel", handleTouchEnd);
}

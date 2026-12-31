import type { ScreenActions } from "../screen-actions";
import {
  currentScreen,
  isInRect,
  overlayLayout,
  pauseButtonRect,
} from "../rendering/overlay";
import type { View } from "../rendering/view";
import type { GameState } from "../types";

export interface Point {
  x: number;
  y: number;
}

// Client coordinates → view coordinates, wherever the canvas is on the page.
export function toViewPoint(
  canvas: HTMLCanvasElement,
  { clientX, clientY }: { clientX: number; clientY: number },
): Point {
  const bounds = canvas.getBoundingClientRect();
  return {
    x: clientX - bounds.left - canvas.clientLeft,
    y: clientY - bounds.top - canvas.clientTop,
  };
}

// Presses the current screen's button, or the pause button during play. Returns
// whether the point was on it.
export function pressButtonAt(
  { x, y }: Point,
  view: View,
  state: GameState,
  actions: ScreenActions,
  isTouchDevice: boolean,
): boolean {
  const screen = currentScreen(state, isTouchDevice);
  const button = screen
    ? overlayLayout(view.width, view.height, screen).button
    : pauseButtonRect(view.width);
  if (!isInRect(x, y, button)) return false;
  if (screen) actions.advance();
  else actions.pause();
  return true;
}

// Touches are handled in touch.ts. Not `mousedown`, which browsers also send
// after a tap.
export function setupMouseInput(
  canvas: HTMLCanvasElement,
  view: View,
  state: GameState,
  actions: ScreenActions,
  isTouchDevice: boolean,
): void {
  canvas.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    pressButtonAt(toViewPoint(canvas, event), view, state, actions, isTouchDevice);
  });
}

import { beforeEach, describe, expect, it, vi } from "vitest";
import { FIRE_BUTTON, JOYSTICK } from "../config";
import { World } from "../ecs/world";
import { createGameState, pauseGame } from "../game-state";
import { setupMouseInput } from "../input/screen-buttons";
import { applyJoystickInput, setupTouchInput } from "../input/touch";
import {
  currentScreen,
  overlayLayout,
  pauseButtonRect,
} from "../rendering/overlay";
import { computeView, type View } from "../rendering/view";
import type { GameState } from "../types";

let world = new World(3200);
let { input, playerTag } = world.stores;

const WIDTH = 320;
const HEIGHT = 568;
// Where the canvas content starts in the viewport.
const LEFT = 5;
const TOP = 23;
const BORDER = 3;

const FIRE = {
  x: WIDTH - FIRE_BUTTON.margin - FIRE_BUTTON.size / 2,
  top: HEIGHT - FIRE_BUTTON.margin - FIRE_BUTTON.size,
  bottom: HEIGHT - FIRE_BUTTON.margin,
};
const STICK = {
  x: JOYSTICK.margin + JOYSTICK.size / 2,
  y: HEIGHT - JOYSTICK.margin - JOYSTICK.size / 2,
};

type Finger = { identifier: number; clientX: number; clientY: number };

// A finger at a position given in view coordinates.
function finger(identifier: number, x: number, y: number): Finger {
  return { identifier, clientX: x + LEFT, clientY: y + TOP };
}

let state: GameState;
let send: (type: string, changed: Finger[], all?: Finger[]) => void;
let click: (x: number, y: number, fields?: object) => void;
let player: number;
let view: View;
const actions = { advance: vi.fn(), pause: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  world = new World(3200);
  ({ input, playerTag } = world.stores);
  state = createGameState(world);
  player = world.createEntity();
  playerTag[player] = true;
  input[player] = { left: false, right: false, up: false, fire: false };

  const handlers: Record<string, (event: unknown) => void> = {};
  const canvas = {
    // Three canvas pixels per CSS pixel, which must not affect the hit areas.
    width: WIDTH * 3,
    height: HEIGHT * 3,
    clientLeft: BORDER,
    clientTop: BORDER,
    getBoundingClientRect: () => ({ left: LEFT - BORDER, top: TOP - BORDER }),
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      handlers[type] = handler;
    },
  };
  view = computeView(WIDTH, HEIGHT);
  setupTouchInput(
    canvas as unknown as HTMLCanvasElement,
    view,
    state,
    actions,
  );
  setupMouseInput(
    canvas as unknown as HTMLCanvasElement,
    view,
    state,
    actions,
    false,
  );
  click = (x, y, fields = {}) =>
    handlers.pointerdown({
      pointerType: "mouse",
      button: 0,
      clientX: x + LEFT,
      clientY: y + TOP,
      ...fields,
    });
  send = (type, changed, all = changed) =>
    handlers[type]({
      changedTouches: changed,
      touches: all,
      preventDefault: () => {},
    });
});

describe("touch input", () => {
  it.each([
    ["just above", FIRE.top - 1, false],
    ["top edge", FIRE.top + 1, true],
    ["bottom edge", FIRE.bottom - 1, true],
    ["just below", FIRE.bottom + 1, false],
  ])("fires only where the button is drawn: %s", (_name, y, fires) => {
    send("touchstart", [finger(0, FIRE.x, y)]);

    expect(input[player].fire).toBe(fires);
  });

  it("keeps a tap that ends before the next tick, and fires once per touch", () => {
    const tap = finger(0, FIRE.x, FIRE.top + 10);
    send("touchstart", [tap]);
    send("touchend", [tap], []);
    expect(input[player].fire).toBe(true);

    send("touchstart", [tap]);
    input[player].fire = false; // consumed by a tick
    send("touchmove", [tap]);
    expect(input[player].fire).toBe(false);
  });

  it("measures joystick movement from its drawn centre", () => {
    const threshold = JOYSTICK.size * JOYSTICK.deadzone;
    send("touchstart", [finger(0, STICK.x, STICK.y)]);

    send("touchmove", [finger(0, STICK.x, STICK.y - threshold + 1)]);
    expect(state.joystick.dir.up).toBe(false);

    send("touchmove", [finger(0, STICK.x, STICK.y - threshold - 1)]);
    expect(state.joystick.dir.up).toBe(true);
  });

  it("steers as soon as the joystick is touched, without a slide", () => {
    const edge = JOYSTICK.size / 2 - 5;
    send("touchstart", [finger(0, STICK.x + edge, STICK.y)]);
    expect(state.joystick.dir).toEqual({ left: false, right: true, up: false });
    send("touchend", [finger(0, STICK.x + edge, STICK.y)], []);

    send("touchstart", [finger(1, STICK.x, STICK.y - edge)]);
    expect(state.joystick.dir).toEqual({ left: false, right: false, up: true });
  });

  it("stops the player when the joystick is released", () => {
    send("touchstart", [finger(0, STICK.x, STICK.y)]);
    const moved = finger(0, STICK.x + JOYSTICK.size / 2, STICK.y);
    send("touchmove", [moved]);
    applyJoystickInput(world, state.joystick, true);
    expect(input[player].right).toBe(true);

    send("touchend", [moved], []);

    expect(input[player].right).toBe(false);
  });

  it("does not fire for a finger that was already resting on the button", () => {
    const resting = finger(0, FIRE.x, FIRE.top + 10);
    const stick = finger(1, STICK.x, STICK.y);

    send("touchstart", [stick], [resting, stick]);

    expect(input[player].fire).toBe(false);
    expect(state.joystick.touchId).toBe(1);
  });

  it("follows the controls when the window is resized", () => {
    Object.assign(view, computeView(568, 320));

    send("touchstart", [finger(0, FIRE.x, FIRE.top + 10)]);
    expect(input[player].fire).toBe(false);

    send("touchstart", [
      finger(1, 568 - FIRE_BUTTON.margin - 10, 320 - FIRE_BUTTON.margin - 10),
      finger(2, STICK.x, 320 - JOYSTICK.margin - JOYSTICK.size / 2),
    ]);
    expect(input[player].fire).toBe(true);
    expect(state.joystick.touchId).toBe(2);
    expect(state.joystick.dir.up).toBe(false);
  });

  it.each(["start", "paused", "won", "lost"] as const)("advances from %s only on a new touch inside the button", (phase) => {
    state.phase = phase;
    if (phase === "won" || phase === "lost") state.outcome = phase;
    const screen = currentScreen(state, true);
    if (!screen) throw new Error("no screen");
    const { button } = overlayLayout(WIDTH, HEIGHT, screen);
    const x = button.x + button.width / 2;
    const inside = finger(0, x, button.y + button.height - 1);
    const outside = finger(1, x, button.y - 1);

    send("touchstart", [outside], [inside, outside]);
    expect(actions.advance).not.toHaveBeenCalled();

    send("touchstart", [inside]);
    expect(actions.advance).toHaveBeenCalledTimes(1);
    expect(actions.pause).not.toHaveBeenCalled();
  });

  it("pauses with a second finger while the joystick is held", () => {
    const { x, y, width, height } = pauseButtonRect(WIDTH);
    const stick = finger(0, STICK.x, STICK.y);
    send("touchstart", [stick]);
    expect(actions.pause).not.toHaveBeenCalled();

    const pause = finger(1, x + width / 2, y + height / 2);
    send("touchstart", [pause], [stick, pause]);
    expect(actions.pause).toHaveBeenCalledTimes(1);
  });

  it("ignores a joystick finger held through a pause until it is lifted", () => {
    const stick = finger(0, STICK.x, STICK.y);
    const moved = finger(0, STICK.x + JOYSTICK.size / 2, STICK.y);
    send("touchstart", [stick]);
    send("touchmove", [moved]);
    applyJoystickInput(world, state.joystick, true);
    pauseGame(state);
    expect(input[player].right).toBe(false);
    state.phase = "playing";

    send("touchmove", [moved]);
    applyJoystickInput(world, state.joystick, true);
    expect(input[player].right).toBe(false);

    send("touchend", [moved], []);
    send("touchstart", [stick]);
    send("touchmove", [moved]);
    applyJoystickInput(world, state.joystick, true);
    expect(input[player].right).toBe(true);
  });

  it("controls the World that replaced the first one", () => {
    const next = new World(3200);
    const id = next.createEntity();
    next.stores.playerTag[id] = true;
    next.stores.input[id] = { left: false, right: true, up: false, fire: false };
    Object.assign(state, createGameState(next));

    const stick = finger(1, STICK.x, STICK.y);
    send("touchstart", [finger(0, FIRE.x, FIRE.top + 10), stick]);
    expect(next.stores.input[id].fire).toBe(true);
    expect(input[player].fire).toBe(false);

    send("touchend", [stick], []);
    expect(next.stores.input[id].right).toBe(false);
  });

  it.each(["won", "start", "paused"] as const)("controls do nothing on the %s screen", (phase) => {
    state.phase = phase;
    if (phase === "won") state.outcome = phase;

    send("touchstart", [
      finger(0, FIRE.x, FIRE.top + 10),
      finger(1, STICK.x, STICK.y),
    ]);

    expect(input[player].fire).toBe(false);
    expect(state.joystick.active).toBe(false);
  });
});

describe("mouse input", () => {
  it.each(["start", "paused", "won", "lost"] as const)("presses the button on %s", (phase) => {
    state.phase = phase;
    if (phase === "won" || phase === "lost") state.outcome = phase;
    const screen = currentScreen(state, false);
    if (!screen) throw new Error("no screen");
    const { button } = overlayLayout(WIDTH, HEIGHT, screen);
    const x = button.x + button.width / 2;
    const y = button.y + 1;

    click(x, button.y - 1);
    click(x, y, { button: 2 });
    click(x, y, { pointerType: "touch" }); // also sent as a touch event
    expect(actions.advance).not.toHaveBeenCalled();

    click(x, y);
    expect(actions.advance).toHaveBeenCalledTimes(1);
  });

  it("pauses, and does nothing elsewhere", () => {
    const { x, y } = pauseButtonRect(WIDTH);
    click(FIRE.x, FIRE.top + 10);
    click(x - 1, y + 1);
    expect(actions.pause).not.toHaveBeenCalled();
    click(x + 1, y + 1);
    expect(actions.pause).toHaveBeenCalledTimes(1);
    expect(actions.advance).not.toHaveBeenCalled();
    expect(input[player].fire).toBe(false);
  });
});

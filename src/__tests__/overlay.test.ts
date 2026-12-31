import { describe, expect, it } from "vitest";
import { FIRE_BUTTON, JOYSTICK, LEVELS, OVERLAY } from "../config";
import { World } from "../ecs/world";
import { createGameState, endGame } from "../game-state";
import {
  currentScreen,
  isInRect,
  overlayLayout,
  pauseButtonRect,
  type ButtonRect,
  type Screen,
} from "../rendering/overlay";
import type { GameState } from "../types";

const SCREENS = ["start", "paused", "cleared", "won", "lost", "failed"] as const;

function stateIn(screen: (typeof SCREENS)[number]): GameState {
  if (screen === "start" || screen === "paused") {
    return createGameState(new World(3200), screen);
  }
  const level = screen === "won" ? LEVELS.length - 1 : 0;
  const state = createGameState(new World(3200), "playing", { level, score: 0 });
  endGame(state, screen === "lost" ? "lost" : "won");
  state.loadFailed = screen === "failed";
  return state;
}

function screenOf(name: Parameters<typeof stateIn>[0], touch = true): Screen {
  const screen = currentScreen(stateIn(name), touch);
  if (!screen) throw new Error(`No screen for ${name}`);
  return screen;
}

const SIZES = [
  [320, 568],
  [568, 320],
  [768, 1024],
  [1920, 1080],
];

// Where the sound button is in index.html.
const soundButton = (width: number): ButtonRect => ({
  x: width - 16 - 88,
  y: 12,
  width: 88,
  height: 44,
});

describe("currentScreen", () => {
  it("shows nothing during play", () => {
    expect(currentScreen(createGameState(new World(3200)), true)).toBeNull();
  });

  it.each([
    ["start", "FEFC SIDESCROLLER", "START"],
    ["paused", "PAUSED", "RESUME"],
    ["cleared", "LEVEL 1 CLEAR!", "NEXT LEVEL"],
    ["failed", "LEVEL 1 CLEAR!", "NEXT LEVEL"],
    ["won", "YOU WIN!", "PLAY AGAIN"],
    ["lost", "GAME OVER", "RESTART"],
  ] as const)("has a title and button for %s", (name, title, button) => {
    expect(screenOf(name)).toMatchObject({ title, button });
    expect(screenOf(name, false)).toMatchObject({ title, button });
  });

  it("keeps the outcome while loading", () => {
    const state = stateIn("lost");
    state.score = 30;
    state.phase = "loading";
    expect(currentScreen(state, true)).toMatchObject({
      title: "GAME OVER",
      lines: ["Score: 30"],
      hint: "Loading...",
    });
  });

  it.each([
    [{ score: 90, toBeat: 90, beaten: false }, "Score: 30. Best: 90"],
    [{ score: 30, toBeat: 20, beaten: true }, "New best score: 30!"],
    [{ score: 0, toBeat: 0, beaten: false }, "Score: 30"],
  ])("shows the best score in one line: %o", (best, line) => {
    for (const name of ["cleared", "won", "lost"] as const) {
      const state = stateIn(name);
      Object.assign(state, { score: 30, best });
      expect(currentScreen(state, true)?.lines).toEqual([line]);
    }
  });

  it("says when the next level did not load", () => {
    expect(screenOf("cleared").lines).toHaveLength(1);
    expect(screenOf("failed").lines).toEqual([
      "Score: 0",
      "The level did not load. Try again.",
    ]);
  });

  it.each(["start", "paused"] as const)("explains every control on %s", (name) => {
    const keys = screenOf(name, false).lines.join("\n");
    for (const word of ["arrow", "Space", "Esc", "Sound: M"]) {
      expect(keys).toContain(word);
    }
    const touch = screenOf(name).lines.join("\n");
    for (const word of ["Joystick", "FIRE", "Pause", "Sound", "WASD", "Space", "Esc"]) {
      expect(touch).toContain(word);
    }
  });
});

describe("pauseButtonRect", () => {
  it.each(SIZES)("is clear of the sound button at %ix%i", (width) => {
    const pause = pauseButtonRect(width);
    expect(overlaps(pause, soundButton(width))).toBe(false);
    expect(pause.x).toBeGreaterThan(150); // the score is on the left
  });
});

function overlaps(a: ButtonRect, b: ButtonRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe("overlayLayout", () => {
  const cases = SCREENS.flatMap((name) =>
    SIZES.map(([width, height]) => [name, width, height] as const),
  );

  it.each(cases)("stacks %s from below the top buttons at %ix%i", (name, width, height) => {
    for (const screen of [screenOf(name), screenOf(name, false)]) {
      const { titleY, titleSize, lineYs, hintY, button } = overlayLayout(
        width,
        height,
        screen,
      );
      const half = OVERLAY.lineHeight / 2;
      const sound = soundButton(width);
      let bottom = sound.y + sound.height;
      for (const [y, halfHeight] of [
        [titleY, titleSize / 2],
        ...lineYs.map((lineY) => [lineY, half]),
        [hintY, half],
      ]) {
        expect(y - halfHeight).toBeGreaterThanOrEqual(bottom - 1e-9);
        bottom = y + halfHeight;
      }
      expect(lineYs).toHaveLength(screen.lines.length);
      expect(bottom).toBeLessThanOrEqual(height);
      expect(button.y).toBeGreaterThanOrEqual(bottom);
    }
  });

  it("keeps the button on screen in a window too short for the text", () => {
    const { button } = overlayLayout(568, 230, screenOf("start"));
    expect(button.y + button.height).toBeLessThanOrEqual(230);
  });

  it.each(cases)("keeps the %s button on screen without touch at %ix%i", (name, width, height) => {
    const { button } = overlayLayout(width, height, screenOf(name, false));

    expect(button.x).toBeGreaterThanOrEqual(0);
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    expect(button.y + button.height).toBeLessThanOrEqual(height);
  });

  it.each(cases)("keeps the %s button on screen and clear of the controls at %ix%i", (name, width, height) => {
    const { button } = overlayLayout(width, height, screenOf(name));

    expect(button.x).toBeGreaterThanOrEqual(0);
    expect(button.y).toBeGreaterThanOrEqual(0);
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    expect(button.y + button.height).toBeLessThanOrEqual(height);

    const joystick = {
      x: JOYSTICK.margin,
      y: height - JOYSTICK.margin - JOYSTICK.size,
      width: JOYSTICK.size,
      height: JOYSTICK.size,
    };
    const fire = {
      x: width - FIRE_BUTTON.margin - FIRE_BUTTON.size,
      y: height - FIRE_BUTTON.margin - FIRE_BUTTON.size,
      width: FIRE_BUTTON.size,
      height: FIRE_BUTTON.size,
    };
    expect(overlaps(button, joystick)).toBe(false);
    expect(overlaps(button, fire)).toBe(false);
  });
});

describe("isInRect", () => {
  const rect = { x: 10, y: 20, width: 100, height: 50 };

  it("accepts points inside", () => {
    expect(isInRect(60, 45, rect)).toBe(true);
  });

  it.each([
    [9, 45],
    [111, 45],
    [60, 19],
    [60, 71],
  ])("rejects (%i, %i) outside", (x, y) => {
    expect(isInRect(x, y, rect)).toBe(false);
  });
});

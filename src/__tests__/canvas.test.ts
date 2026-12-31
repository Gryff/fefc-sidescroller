import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { INVULNERABILITY, JOYSTICK, OVERLAY, POWER_UP_HUD, VIEW } from "../config";
import { bestForNewRun } from "../best-score";
import { World } from "../ecs/world";
import { createGameState } from "../game-state";
import { createCanvas } from "../rendering/canvas";
import { currentScreen, pauseButtonRect } from "../rendering/overlay";
import { powerUpHudRect } from "../rendering/power-ups";
import { render } from "../rendering/renderer";
import { computeView } from "../rendering/view";
import type { GameAssets, GameContext } from "../types";

let world = new World(3200);
let { playerTag, position, sprite } = world.stores;

// Like a real context: save and restore cover the smoothing setting and the
// transform, and methods the tests do not look at do nothing.
function fakeContext() {
  const initial = { smoothed: true, sx: 1, sy: 1, x: 0, y: 0 };
  let now = initial;
  const saved: (typeof now)[] = [];
  // The drawn rectangle is in canvas pixels.
  const drawn: { image: unknown; smoothed: boolean; rect: number[] }[] = [];
  const base: Record<string, unknown> = {
    reset: () => (now = initial),
    save: () => saved.push(now),
    restore: () => (now = saved.pop() ?? now),
    scale: (x: number, y: number) =>
      (now = { ...now, sx: now.sx * x, sy: now.sy * y }),
    translate: (x: number, y: number) =>
      (now = { ...now, x: now.x + x * now.sx, y: now.y + y * now.sy }),
    drawImage: (image: unknown, ...args: number[]) => {
      const [x, y, width, height] = args.slice(-4);
      drawn.push({
        image,
        smoothed: now.smoothed,
        rect: [
          now.x + x * now.sx,
          now.y + y * now.sy,
          width * now.sx,
          height * now.sy,
        ],
      });
    },
  };
  Object.defineProperty(base, "imageSmoothingEnabled", {
    get: () => now.smoothed,
    set: (smoothed: boolean) => (now = { ...now, smoothed }),
  });
  const ctx = new Proxy(base, {
    get: (target, key: string) => (key in target ? target[key] : () => {}),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, drawn };
}

// Setting either size resets the context, as in a browser.
class FakeCanvas {
  context: CanvasRenderingContext2D | null = null;
  style = { width: "", height: "" };
  private size = { width: 300, height: 150 };

  get width(): number {
    return this.size.width;
  }
  set width(value: number) {
    this.size.width = value;
    this.reset();
  }
  get height(): number {
    return this.size.height;
  }
  set height(value: number) {
    this.size.height = value;
    this.reset();
  }
  getContext(): CanvasRenderingContext2D | null {
    return this.context;
  }
  private reset(): void {
    this.context?.reset();
  }
}

let element: unknown;
let canvas: FakeCanvas;
let drawn: ReturnType<typeof fakeContext>["drawn"];
let page: {
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  resize: () => void;
};

beforeEach(() => {
  world = new World(3200);
  ({ playerTag, position, sprite } = world.stores);
  canvas = new FakeCanvas();
  const context = fakeContext();
  canvas.context = context.ctx;
  drawn = context.drawn;
  element = canvas;
  page = {
    innerWidth: 800,
    innerHeight: 600,
    devicePixelRatio: 1,
    resize: () => {},
  };
  vi.stubGlobal("HTMLCanvasElement", FakeCanvas);
  vi.stubGlobal("document", { getElementById: () => element });
  vi.stubGlobal(
    "window",
    Object.assign(page, {
      addEventListener: (type: "resize", handler: () => void) => {
        page[type] = handler;
      },
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createCanvas", () => {
  it("fills the window with smoothing off, also after a resize", () => {
    const { ctx, view } = createCanvas();

    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect(ctx.imageSmoothingEnabled).toBe(false);

    page.innerWidth = 600;
    page.innerHeight = 800;
    page.resize();

    expect([canvas.width, canvas.height]).toEqual([600, 800]);
    expect(view).toEqual(computeView(600, 800));
    expect(ctx.imageSmoothingEnabled).toBe(false);
  });

  it("has a canvas pixel for every screen pixel", () => {
    page.devicePixelRatio = 3;
    createCanvas();

    expect([canvas.width, canvas.height]).toEqual([2400, 1800]);
    expect(canvas.style).toEqual({ width: "800px", height: "600px" });
  });

  it.each([
    ["missing", null],
    ["not a canvas", {}],
  ])("names the element when it is %s", (_, found) => {
    element = found;
    expect(createCanvas).toThrow('no <canvas id="gameCanvas">');
  });

  it("says so when there is no 2D context", () => {
    canvas.context = null;
    expect(createCanvas).toThrow("cannot draw on a 2D canvas");
  });
});

describe("render", () => {
  let assets: GameAssets;
  let player: number;

  beforeEach(() => {
    const image = { complete: true, width: 3072, height: 1024 };
    assets = {
      backgroundImage: { ...image },
      joystickImage: { ...image },
    } as unknown as GameAssets;
    player = world.createEntity();
    playerTag[player] = true;
    position[player] = { x: 100, y: 0 };
    sprite[player] = {
      image: { ...image } as HTMLImageElement,
      width: 64,
      height: 64,
      frameCount: 1,
      currentFrame: 0,
    };
  });

  it("smooths the background and joystick but not the sprites, and hides no sprite", () => {
    const { ctx, view } = createCanvas();
    const gameCtx = { ctx, view, isTouchDevice: true } as GameContext;

    // Twice, so a setting left behind by the first frame shows in the second.
    render(gameCtx, createGameState(world), assets);
    render(gameCtx, createGameState(world), assets);

    const frame = [
      { image: assets.backgroundImage, smoothed: true },
      { image: assets.joystickImage, smoothed: true },
      { image: sprite[player].image, smoothed: false },
    ];
    expect(drawn).toMatchObject([...frame, ...frame]);
    expect(drawn).toHaveLength(6);
  });

  it.each(["won", "loading"] as const)("shows the outcome while %s", (phase) => {
    const { ctx, view } = createCanvas();
    const fillText = vi.fn();
    Object.assign(ctx, { fillText });
    const state = createGameState(world);
    state.outcome = "won";
    state.phase = phase;

    render({ ctx, view } as GameContext, state, assets);

    expect(fillText.mock.calls.map(([text]) => text as string)).toContain(
      "LEVEL 1 CLEAR!",
    );
    expect(drawn.map(({ image }) => image)).toContain(sprite[player].image);
  });

  it.each([true, false])("draws every text of a screen, readable, with touch %s", (isTouchDevice) => {
    const { ctx, view } = createCanvas();
    const texts: [string, unknown][] = [];
    Object.assign(ctx, {
      fillText: (text: string) => texts.push([text, ctx.fillStyle]),
    });
    const state = createGameState(world, "paused");

    render({ ctx, view, isTouchDevice } as GameContext, state, assets);

    const screen = currentScreen(state, isTouchDevice);
    if (!screen) throw new Error("no screen");
    const { title, titleColor, lines, hint, button } = screen;
    expect(texts.slice(texts.findIndex(([text]) => text === title))).toEqual([
      [title, titleColor],
      ...[...lines, hint, button].map((text) => [
        text,
        OVERLAY.textColor,
      ]),
    ]);
  });

  it.each([
    ["playing", false],
    ["paused", true],
  ] as const)("while %s, draws a player in the hidden part of the blink: %s", (phase, shown) => {
    const { ctx, view } = createCanvas();
    const { invulnerable } = world.stores;
    invulnerable[player] = { remaining: INVULNERABILITY.blinkIntervalMs };

    render({ ctx, view } as GameContext, createGameState(world, phase), assets);

    const images = drawn.map(({ image }) => image);
    expect(images.includes(sprite[player].image)).toBe(shown);
  });

  it("keeps any score clear of the pause button", () => {
    page.innerWidth = 320;
    const { ctx, view } = createCanvas();
    const fillText = vi.fn();
    Object.assign(ctx, { fillText });
    const state = createGameState(world);
    state.score = 123456;

    render({ ctx, view } as GameContext, state, assets);

    const [text, x, , maxWidth] = fillText.mock.calls[0] as [string, ...number[]];
    expect(text).toContain("123456");
    expect(x + maxWidth).toBeLessThan(pauseButtonRect(320).x);
  });

  it.each([
    ["start", 130, "Best: 130"],
    ["start", 0, "Score: 0"],
    ["playing", 130, "Score: 0"],
  ] as const)("while %s with a best score of %i, shows %s", (phase, best, expected) => {
    const { ctx, view } = createCanvas();
    const texts: string[] = [];
    Object.assign(ctx, { fillText: (text: string) => texts.push(text) });
    const state = createGameState(world, phase, undefined, bestForNewRun(best));

    render({ ctx, view } as GameContext, state, assets);

    expect(texts.filter((text) => /Best|Score/.test(text))).toEqual([expected]);
    // The screen would dim it.
    if (best && phase === "start") expect(texts.at(-1)).toBe(expected);
  });

  it("draws every kind of pickup differently", () => {
    const { ctx, view } = createCanvas();
    const { pickup, pickupTag } = world.stores;
    const looks = (["coin", "health", "speed", "damage"] as const).map((kind) => {
      const shapes: unknown[] = [];
      Object.assign(ctx, {
        lineTo: (...point: number[]) => shapes.push(point),
        fill: () => shapes.push(ctx.fillStyle),
      });
      drawn.length = 0;
      const id = world.createEntity();
      pickup[id] = { kind, value: 1 };
      pickupTag[id] = true;
      position[id] = { x: 300, y: 0 };
      render({ ctx, view } as GameContext, createGameState(world), assets);
      world.destroyEntity(id);
      // Only shots are donuts, so a pickup is drawn without any image.
      expect(drawn.map(({ image }) => image)).toEqual([
        assets.backgroundImage,
        sprite[player].image,
      ]);
      return JSON.stringify(shapes);
    });
    expect(new Set(looks).size).toBe(4);
  });

  it.each([
    ["playing", true, null],
    ["paused", true, null],
    ["won", false, "won"],
  ] as const)("while %s, shows the time left of both power-ups: %s", (phase, shown, outcome) => {
    const { ctx, view } = createCanvas();
    const fillRect = vi.fn();
    Object.assign(ctx, { fillRect });
    world.stores.powerUps[player] = {
      speed: { remaining: 2500, duration: 5000 },
      damage: { remaining: 9000, duration: 12000 },
    };
    const state = createGameState(world, phase);
    state.outcome = outcome;

    render({ ctx, view } as GameContext, state, assets);

    const widths = fillRect.mock.calls
      .filter(([, , , height]) => height === POWER_UP_HUD.barHeight)
      .map(([, , width]) => (width as number) / POWER_UP_HUD.barWidth);
    expect(widths).toEqual(shown ? [1, 0.5, 1, 0.75] : []);
  });

  it("fits both power-ups between the score, buttons and controls", () => {
    const scoreBottom = 16 + 24;
    for (const [width, height] of [[320, 568], [568, 320]]) {
      const pause = pauseButtonRect(width);
      const joystickTop = height - JOYSTICK.margin - JOYSTICK.size;
      for (const rect of [powerUpHudRect(0), powerUpHudRect(1)]) {
        expect(rect.y).toBeGreaterThan(scoreBottom);
        expect(rect.x + rect.width).toBeLessThan(pause.x);
        expect(rect.y + rect.height).toBeLessThan(joystickTop);
      }
      expect(powerUpHudRect(1).x).toBeGreaterThan(
        powerUpHudRect(0).x + powerUpHudRect(0).width,
      );
    }
  });

  it("keeps the level, controls and touch areas in place after a rotation", () => {
    page.devicePixelRatio = 2;
    const { ctx, view } = createCanvas();
    const gameCtx = { ctx, view, isTouchDevice: true } as GameContext;
    const state = createGameState(world);
    state.camera.x = 60;
    const rects = () => drawn.splice(0).map(({ rect }) => rect);

    render(gameCtx, state, assets);
    // The ground is 200 px above the bottom, and the player is drawn around it.
    expect(rects()).toEqual([
      [0, 0, 1600, 1200],
      [2 * 32, 2 * (600 - 160), 256, 256],
      [2 * (40 - 32), 2 * (400 - 32), 128, 128],
    ]);

    // Half the height the level needs, so the level is drawn at half its size.
    page.innerHeight = VIEW.minWorldHeight / 2;
    page.resize();
    render(gameCtx, state, assets);
    expect(rects()).toEqual([
      [0, 0, 1600, 510],
      [2 * 32, 2 * (255 - 160), 256, 256],
      [40 - 32, 510 - 200 - 32, 64, 64],
    ]);
  });
});

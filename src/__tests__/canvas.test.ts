import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEntity,
  playerTag,
  position,
  resetStores,
  sprite,
} from "../ecs/stores";
import { createGameState } from "../game-state";
import { createCanvas } from "../rendering/canvas";
import { render } from "../rendering/renderer";
import type { GameAssets, GameContext } from "../types";

// Like a real context: save and restore cover the smoothing setting, and
// methods the tests do not look at do nothing.
function fakeContext() {
  const saved: boolean[] = [];
  const drawn: { image: unknown; smoothed: boolean }[] = [];
  const base: Record<string, unknown> = {
    imageSmoothingEnabled: true,
    save: () => saved.push(ctx.imageSmoothingEnabled),
    restore: () => {
      ctx.imageSmoothingEnabled = saved.pop() ?? ctx.imageSmoothingEnabled;
    },
    drawImage: (image: unknown) =>
      drawn.push({ image, smoothed: ctx.imageSmoothingEnabled }),
  };
  const ctx = new Proxy(base, {
    get: (target, key: string) => (key in target ? target[key] : () => {}),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, drawn };
}

// Setting either size resets the context, as in a browser.
class FakeCanvas {
  context: CanvasRenderingContext2D | null = null;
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
    if (this.context) this.context.imageSmoothingEnabled = true;
  }
}

let element: unknown;
let canvas: FakeCanvas;
let drawn: ReturnType<typeof fakeContext>["drawn"];
let page: { innerWidth: number; innerHeight: number; resize: () => void };

beforeEach(() => {
  resetStores();
  canvas = new FakeCanvas();
  const context = fakeContext();
  canvas.context = context.ctx;
  drawn = context.drawn;
  element = canvas;
  page = { innerWidth: 800, innerHeight: 600, resize: () => {} };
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
    const { ctx } = createCanvas();

    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect(ctx.imageSmoothingEnabled).toBe(false);

    page.innerWidth = 600;
    page.innerHeight = 800;
    page.resize();

    expect([canvas.width, canvas.height]).toEqual([600, 800]);
    expect(ctx.imageSmoothingEnabled).toBe(false);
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
  it("smooths the background and joystick but not the sprites", () => {
    const image = { complete: true, width: 3072, height: 1024 };
    const assets = {
      backgroundImage: { ...image },
      joystickImage: { ...image },
    } as unknown as GameAssets;
    const player = createEntity();
    playerTag[player] = true;
    position[player] = { x: 100, y: 100 };
    sprite[player] = {
      image: { ...image } as HTMLImageElement,
      width: 64,
      height: 64,
      frameCount: 1,
      currentFrame: 0,
    };
    const gameCtx = { ...createCanvas(), isTouchDevice: true } as GameContext;

    // Twice, so a setting left behind by the first frame shows in the second.
    render(gameCtx, createGameState(), assets);
    render(gameCtx, createGameState(), assets);

    const frame = [
      { image: assets.backgroundImage, smoothed: true },
      { image: sprite[player].image, smoothed: false },
      { image: assets.joystickImage, smoothed: true },
    ];
    expect(drawn).toEqual([...frame, ...frame]);
  });
});

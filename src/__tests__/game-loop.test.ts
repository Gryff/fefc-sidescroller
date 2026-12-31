import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameAudio, MusicName, SfxName } from "../audio";
import {
  CHARACTER_ANIMATIONS,
  COLLISION_LAYER,
  COLLISION_MASK,
  PLAYER,
  POWER_UPS,
} from "../config";
import { World } from "../ecs/world";
import { startGameLoop } from "../game-loop";
import { createGameState, pauseGame, enterNextLevel } from "../game-state";
import { setupKeyboardInput } from "../input/keyboard";
import { render } from "../rendering/renderer";
import { computeView } from "../rendering/view";
import { createScreenActions } from "../screen-actions";
import type { GameAssets, GameContext, GameState } from "../types";

let world = new World(3200);
let {
  bossTag,
  damage,
  enemyTag,
  health,
  input,
  invulnerable,
  pickup,
  position,
  projectile,
  sprite,
  velocity,
} = world.stores;

vi.mock("../rendering/renderer", () => ({ render: vi.fn() }));

const FRAME_MS = 1000 / 60;
const PLAYER_X = 100;
const FAR_X = 600;

let state: GameState;
let gameCtx: GameContext;
let playerId: number;
const playSfx = vi.fn<(name: SfxName) => void>();
const playMusic = vi.fn<(name: MusicName) => void>();
let nextFrame: FrameRequestCallback;
let now: number;

function tick(count = 1): void {
  for (let i = 0; i < count; i++) nextFrame((now += FRAME_MS));
}

function spawn(
  layer: keyof typeof COLLISION_LAYER,
  x: number,
  into = world,
): number {
  const { collider, position } = into.stores;
  const id = into.createEntity();
  position[id] = { x, y: 0 };
  collider[id] = {
    width: 20,
    height: 20,
    offsetX: 0,
    offsetY: 0,
    layer: COLLISION_LAYER[layer],
    mask: COLLISION_MASK[layer],
  };
  return id;
}

function spawnPlayer(into: World): number {
  const { input, playerTag, velocity } = into.stores;
  const id = spawn("PLAYER", PLAYER_X, into);
  playerTag[id] = true;
  velocity[id] = { x: 0, y: 0 };
  input[id] = { left: false, right: false, up: false, fire: false };
  return id;
}

function spawnShotEnemy(hp: number): number {
  const id = spawn("ENEMY", FAR_X);
  enemyTag[id] = true;
  health[id] = { current: hp, max: hp };
  projectile[spawn("PROJECTILE", FAR_X)] = { active: true, damage: 1 };
  return id;
}

const sounds = () => playSfx.mock.calls.map(([name]) => name);

beforeEach(() => {
  world = new World(3200);
  ({
    bossTag,
    damage,
    enemyTag,
    health,
    input,
    invulnerable,
    pickup,
    position,
    projectile,
    sprite,
    velocity,
  } = world.stores);
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    nextFrame = callback;
    return 0;
  });

  playerId = spawnPlayer(world);
  health[playerId] = { current: 2, max: 5 };

  now = 0;
  state = createGameState(world);
  playSfx.mockClear();
  playMusic.mockClear();
  gameCtx = {
    view: computeView(1280, 720),
    isTouchDevice: false,
    projectileSpriteTemplate: { image: { complete: true } },
    audio: { playSfx, playMusic, resume: vi.fn(), suspend: vi.fn() } as unknown as GameAudio,
  } as unknown as GameContext;
  startGameLoop(gameCtx, state, {} as GameAssets);
  tick(); // the first tick has a zero delta
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("game loop sounds", () => {
  it("is silent while nothing happens", () => {
    tick(120);
    expect(sounds()).toEqual([]);
    expect(playMusic).not.toHaveBeenCalled();
  });

  it("plays jump, then land", () => {
    input[playerId].up = true;
    tick();
    input[playerId].up = false;
    expect(sounds()).toEqual(["jump"]);
    tick(120);
    expect(sounds()).toEqual(["jump", "land"]);
  });

  it("tells a walker hit from a boss hit", () => {
    spawnShotEnemy(1); // killed, so the next shot can only hit the boss
    tick();
    expect(sounds()).toEqual(["enemyHit"]);

    playSfx.mockClear();
    bossTag[spawnShotEnemy(2)] = true;
    tick();
    expect(sounds()).toEqual(["bossHit"]);
    expect(playMusic).not.toHaveBeenCalled();
  });

  it("plays the sound of each pickup", () => {
    pickup[spawn("PICKUP", PLAYER_X)] = { kind: "coin", value: 10 };
    tick();
    pickup[spawn("PICKUP", PLAYER_X)] = { kind: "health", value: 1 };
    tick(10);
    expect(sounds()).toEqual(["coin", "health"]);
  });

  it("plays the win jingle once", () => {
    bossTag[spawnShotEnemy(1)] = true;
    tick(60);
    expect(sounds()).toEqual(["bossHit"]);
    expect(playMusic.mock.calls).toEqual([["won"]]);
  });

  it("plays a hurt sound per hit and the lose jingle once", () => {
    damage[spawn("OBSTACLE", PLAYER_X)] = { amount: 1 };
    tick();
    expect(sounds()).toEqual(["playerHurt"]);
    expect(playMusic).not.toHaveBeenCalled();

    tick(300);
    expect(sounds()).toEqual(["playerHurt", "playerHurt"]);
    expect(playMusic.mock.calls).toEqual([["lost"]]);
  });

  it("is silent while loading", () => {
    input[playerId].up = true;
    state.phase = "loading";
    tick(5);
    expect(sounds()).toEqual([]);
  });
});

describe.each(["start", "paused", "loading"] as const)("game loop while %s", (phase) => {
  it("keeps drawing the level, which stands still", () => {
    velocity[playerId].x = 3;
    input[playerId].right = true;
    invulnerable[playerId] = { remaining: 500 };
    const before = structuredClone(world.stores);
    state.phase = phase;
    vi.mocked(render).mockClear();

    tick(5);

    expect(render).toHaveBeenCalledTimes(5);
    expect(world.stores).toEqual(before);
  });

  it("keeps the camera inside the level when the window gets wider", () => {
    position[playerId].x = 3100;
    tick();
    expect(state.camera.x).toBe(3200 - 1280);
    state.phase = phase;

    Object.assign(gameCtx.view, computeView(2000, 720));
    tick();

    expect(state.camera.x).toBe(3200 - 2000);
  });
});

describe("pausing in mid-air", () => {
  it("continues the same jump, in the same place", () => {
    const jump = (pauseAt: number): number[] => {
      position[playerId].y = 0;
      velocity[playerId].y = 0;
      tick();
      input[playerId].up = true;
      tick();
      input[playerId].up = false;
      const path: number[] = [];
      for (let i = 0; i < 50; i++) {
        if (i === pauseAt) {
          pauseGame(state);
          now += 60_000; // no frames while the page is hidden
          tick(30);
          state.phase = "playing";
        }
        tick();
        path.push(position[playerId].y);
      }
      return path;
    };
    const paused = jump(12);
    expect(Math.min(...paused)).toBeLessThan(-100);
    jump(-1).forEach((y, i) => expect(paused[i]).toBeCloseTo(y));
  });
});

describe("game loop event order", () => {
  it("plays the sounds of one tick in order, each once, before the jingle", () => {
    tick(); // on the ground, so the player can jump
    playSfx.mockClear();
    input[playerId].fire = true;
    input[playerId].up = true;
    spawnShotEnemy(5);
    spawnShotEnemy(5);
    bossTag[spawnShotEnemy(1)] = true;
    // Every shot hits the first enemy it overlaps: move the boss and its shot away.
    const [boss] = Object.keys(bossTag).map(Number);
    position[boss].x += 100;
    position[boss + 1].x += 100;
    health[playerId].current = 1;
    for (let i = 0; i < 2; i++) {
      damage[spawn("OBSTACLE", PLAYER_X)] = { amount: 1 };
      pickup[spawn("PICKUP", PLAYER_X)] = { kind: "coin", value: 10 };
    }

    tick();

    expect(sounds()).toEqual([
      "shoot",
      "jump",
      "enemyHit",
      "bossHit",
      "playerHurt",
      "coin",
    ]);
    expect(state.score).toBe(20);
    expect(state.phase).toBe("won"); // a boss kill beats a player death
    expect(playMusic.mock.calls).toEqual([["won"]]);
    expect(playMusic.mock.invocationCallOrder[0]).toBeGreaterThan(
      Math.max(...playSfx.mock.invocationCallOrder),
    );
  });
});

describe("best score", () => {
  it("includes a coin taken in the tick that ends the level", () => {
    pickup[spawn("PICKUP", PLAYER_X)] = { kind: "coin", value: 10 };
    bossTag[spawnShotEnemy(1)] = true;
    tick();
    expect(state).toMatchObject({ phase: "won", score: 10, best: { score: 10 } });
  });

  it("does not change before the end", () => {
    pickup[spawn("PICKUP", PLAYER_X)] = { kind: "coin", value: 10 };
    tick(10);
    expect(state).toMatchObject({ phase: "playing", score: 10, best: { score: 0 } });
  });
});

describe("power-ups", () => {
  const active = () => state.world.stores.powerUps[playerId];

  it("speed the player up without scoring, stop while paused, and end", () => {
    pickup[spawn("PICKUP", PLAYER_X)] = { kind: "speed", value: 1 };
    tick(2);
    expect(state.score).toBe(0);
    const taken = active()?.speed?.remaining;
    expect(taken).toBeGreaterThan(900);

    pauseGame(state);
    tick(200);
    expect(active()?.speed?.remaining).toBe(taken);

    state.phase = "playing";
    input[playerId].right = true;
    const { x } = position[playerId];
    tick();
    expect(position[playerId].x - x).toBeCloseTo(
      PLAYER.speed * POWER_UPS.speedMultiplier,
    );
    tick(60);
    expect(active()).toEqual({});
  });

  it.each(["won", "lost"] as const)("are gone in the level after %s", async (phase) => {
    pickup[spawn("PICKUP", PLAYER_X)] = { kind: "damage", value: 60 };
    tick(2);
    expect(active()?.damage).toBeDefined();
    state.phase = phase;
    await enterNextLevel(state, () => {
      const next = new World(3200);
      spawnPlayer(next);
      return Promise.resolve(next);
    });
    tick();
    expect(state.world.stores.powerUps).toEqual({});
  });
});

describe("firing", () => {
  let press: (code: string, repeat?: boolean, key?: string) => void;
  let release: (code: string) => void;
  const shots = () => sounds().filter((name) => name === "shoot").length;
  const projectiles = () =>
    Object.keys(state.world.stores.projectile).length;

  beforeEach(() => {
    const handlers: Record<string, (event: unknown) => void> = {};
    vi.stubGlobal("window", {
      addEventListener: (type: string, handler: (event: unknown) => void) => {
        handlers[type] = handler;
      },
    });
    setupKeyboardInput(
      state,
      createScreenActions(state, gameCtx.audio, () => Promise.reject(new Error())),
    );
    press = (code, repeat = false, key = "") =>
      handlers.keydown({ code, repeat, key });
    release = (code) => handlers.keyup({ code });
  });

  it("fires a tap that ends before the next tick, once", () => {
    press("Space");
    release("Space");
    expect(projectiles()).toBe(0);
    tick(10);
    expect(projectiles()).toBe(1);
    expect(shots()).toBe(1);
    expect(state.player.isAttacking).toBe(true);
  });

  it("fires on every key repeat while Space is held", () => {
    press("Space");
    tick(2);
    for (let i = 0; i < 4; i++) {
      press("Space", true);
      tick(2);
    }
    expect(shots()).toBe(5);
    expect(projectiles()).toBe(5);
  });

  it("starts with Space without firing, however long it is held", () => {
    state.phase = "start";
    press("Space");
    expect(state.phase).toBe("playing");
    for (let i = 0; i < 5; i++) {
      press("Space", true);
      tick(5);
    }
    expect(shots()).toBe(0);
    release("Space");
    press("Space");
    tick();
    expect(shots()).toBe(1);
  });

  it.each([
    ["Escape", ""],
    ["KeyP", "p"],
    ["Enter", ""],
  ])("resumes with %s; Space does nothing and held keys are dropped", (code, key) => {
    press("ArrowRight");
    press("Space");
    press("Escape");
    expect(state.phase).toBe("paused");
    press("ArrowRight", true);
    press("Space", true);
    press("Space");
    expect(state.phase).toBe("paused");

    press(code, false, key);
    expect(state.phase).toBe("playing");
    press(code, true, key); // held: must not pause again
    press("ArrowRight", true);
    press("Space", true);
    tick(5);
    expect(state.phase).toBe("playing");
    expect(shots()).toBe(0);
    expect(position[playerId].x).toBe(PLAYER_X);

    press("ArrowRight");
    tick(5);
    expect(position[playerId].x).toBeGreaterThan(PLAYER_X);
  });

  it("starts at the player's position, facing as on the last tick", () => {
    state.player.facingRight = false;
    press("ArrowRight");
    press("Space");
    tick();
    const [first] = Object.keys(projectile).map(Number);
    expect(velocity[first].x).toBeLessThan(0);
    expect(position[first].x).toBeCloseTo(PLAYER_X + velocity[first].x);
  });

  it("restarts the attack timer", () => {
    state.player.isAttacking = true;
    state.player.attackTimer = 300;
    press("Space");
    tick();
    expect(state.player.attackTimer).toBe(0); // no sprite, so nothing counts
  });

  it("makes no sound and keeps the pooled id if the image is not loaded", () => {
    const image = gameCtx.projectileSpriteTemplate.image as { complete: boolean };
    image.complete = false;
    world.projectilePool.push(99);
    press("Space");
    tick();
    expect(sounds()).toEqual([]);
    expect(world.projectilePool).toEqual([99]);
  });

  it.each(["won", "lost"] as const)(
    "drops a press around the end (%s), also after a restart",
    async (outcome) => {
      if (outcome === "won") {
        bossTag[spawnShotEnemy(1)] = true;
      } else {
        health[playerId].current = 1;
        damage[spawn("OBSTACLE", PLAYER_X)] = { amount: 1 };
      }
      press("Space"); // the last press before the end still fires
      tick();
      expect(state.phase).toBe(outcome);
      expect(shots()).toBe(1);

      press("Space", true);
      tick(5);
      expect(shots()).toBe(1);

      await enterNextLevel(state, () => {
        press("Space", true); // still held while the level loads
        const next = new World(3200);
        spawnPlayer(next);
        press("Space", true);
        return Promise.resolve(next);
      });
      expect(state.phase).toBe("playing");
      tick(5);
      expect(shots()).toBe(1);
      expect(projectiles()).toBe(0);

      // The handlers now act on the new World.
      press("ArrowRight");
      press("Space");
      expect(state.world.stores.input[0]).toMatchObject({ right: true, fire: true });
      release("ArrowRight");
      expect(state.world.stores.input[0].right).toBe(false);
      tick();
      expect(projectiles()).toBe(1);
    },
  );
});

describe.each([
  ["won", "idle"],
  ["lost", "death"],
] as const)("game loop after the game is %s", (outcome, animation) => {
  function endByPlay(): void {
    if (outcome === "won") {
      bossTag[spawnShotEnemy(1)] = true;
    } else {
      health[playerId].current = 1;
      const spikeId = spawn("OBSTACLE", 0);
      position[spikeId] = { ...position[playerId] };
      damage[spikeId] = { amount: 1 };
    }
    tick();
    expect(state.phase).toBe(outcome);
  }

  function expectStopped(): void {
    const { x } = position[playerId];
    tick(10);
    expect(position[playerId].x).toBe(x);
    expect(velocity[playerId].x).toBe(0);
    expect(state.player.isMoving).toBe(false);
  }

  it("stops a player who was running", () => {
    input[playerId].right = true;
    tick();
    expect(velocity[playerId].x).toBeGreaterThan(0);
    expect(state.player.isMoving).toBe(true);

    endByPlay();
    expectStopped();
  });

  it("ignores a joystick that is still held", () => {
    gameCtx.isTouchDevice = true;
    state.joystick.active = true;
    state.joystick.dir.right = true;
    tick();
    expect(velocity[playerId].x).toBeGreaterThan(0);

    endByPlay();
    expectStopped();
  });

  it("lets a player in mid-air fall to the ground", () => {
    input[playerId].up = true;
    tick(5);
    endByPlay();
    const { y } = velocity[playerId];
    expect(y).toBeLessThan(0);

    tick(120);
    expect(position[playerId].y).toBe(0);
  });

  it(`keeps the ${animation} animation`, () => {
    sprite[playerId] = {
      image: {} as HTMLImageElement,
      width: 80,
      height: 64,
      frameCount: 5,
      currentFrame: 0,
      animations: CHARACTER_ANIMATIONS,
      currentAnimation: "idle",
    };
    input[playerId].right = true;
    tick();
    expect(sprite[playerId].currentAnimation).toBe("walk");

    endByPlay();
    tick();
    expect(sprite[playerId].currentAnimation).toBe(animation);
    tick(120);
    expect(sprite[playerId].currentAnimation).toBe(animation);
  });
});

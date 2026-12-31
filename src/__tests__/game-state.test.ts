import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHARACTER_ANIMATIONS, LEVELS } from "../config";
import { World } from "../ecs/world";
import {
  createGameState,
  endGame,
  pauseGame,
  enterNextLevel,
} from "../game-state";
import type { GameOutcome, GameState } from "../types";

let world = new World(3200);
let { enemyTag, input, sprite } = world.stores;

function spawnPlayer(into = world): number {
  const { input, playerTag, sprite } = into.stores;
  const id = into.createEntity();
  playerTag[id] = true;
  input[id] = { left: false, right: false, up: false, fire: false };
  sprite[id] = {
    image: {} as HTMLImageElement,
    width: 80,
    height: 64,
    frameCount: 5,
    currentFrame: 0,
    animations: CHARACTER_ANIMATIONS,
    currentAnimation: "idle",
  };
  return id;
}

function buildWorld(): Promise<World> {
  const next = new World(3200);
  spawnPlayer(next);
  return Promise.resolve(next);
}

function endedState(outcome: GameOutcome): GameState {
  const state = createGameState(world);
  endGame(state, outcome);
  return state;
}

beforeEach(() => {
  world = new World(3200);
  ({ enemyTag, input, sprite } = world.stores);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createGameState", () => {
  it("returns fresh nested objects each call", () => {
    const a = createGameState(world);
    const b = createGameState(world);

    expect(a).toEqual(b);
    expect(a.player).not.toBe(b.player);
    expect(a.camera).not.toBe(b.camera);
    expect(a.joystick).not.toBe(b.joystick);
    expect(a.joystick.dir).not.toBe(b.joystick.dir);
    expect(a.fireButton).not.toBe(b.fireButton);
  });

  it("faces the player towards the level, so a first shot goes right", () => {
    expect(createGameState(world).player.facingRight).toBe(true);
  });
});

describe("endGame", () => {
  it.each(["won", "lost"] as const)("clears the input when %s", (outcome) => {
    const id = spawnPlayer();
    input[id] = { left: true, right: true, up: true, fire: true };
    const state = createGameState(world);

    endGame(state, outcome);

    expect(state.phase).toBe(outcome);
    expect(input[id]).toEqual({
      left: false,
      right: false,
      up: false,
      fire: false,
    });
  });

  it("starts the death animation at frame 0 on a loss", () => {
    const id = spawnPlayer();
    sprite[id].currentFrame = 3;

    endGame(createGameState(world), "lost");

    expect(sprite[id].currentAnimation).toBe("death");
    expect(sprite[id].currentFrame).toBe(0);
  });

  it("leaves the animation alone on a win", () => {
    const id = spawnPlayer();

    endGame(createGameState(world), "won");

    expect(sprite[id].currentAnimation).toBe("idle");
  });

  it("does not throw without a player", () => {
    expect(() => endGame(createGameState(world), "lost")).not.toThrow();
  });
});

describe("pauseGame", () => {
  it("drops everything held, and changes nothing else", () => {
    const id = spawnPlayer();
    const state = createGameState(world);
    state.score = 30;
    const expected = structuredClone({ ...state, phase: "paused" });
    input[id] = { left: true, right: true, up: true, fire: true };
    state.joystick = {
      touchId: 1,
      active: true,
      dir: { left: false, right: true, up: true },
    };
    state.fireButton = { touchId: 2, active: true };

    pauseGame(state);

    expect(structuredClone({ ...state })).toEqual(expected);
  });

  it.each(["start", "paused", "won", "lost", "loading"] as const)(
    "does nothing while %s",
    (phase) => {
      const state = createGameState(world, phase);
      pauseGame(state);
      expect(state.phase).toBe(phase);
    },
  );
});

describe("enterNextLevel", () => {
  it.each(["start", "playing", "paused", "loading"] as const)("does nothing while %s", async (phase) => {
    const id = spawnPlayer();
    const state = createGameState(world);
    state.phase = phase;
    state.score = 30;
    const spy = vi.fn(buildWorld);

    await enterNextLevel(state, spy);

    expect(spy).not.toHaveBeenCalled();
    expect(state.phase).toBe(phase);
    expect(state.score).toBe(30);
    expect(state.world).toBe(world);
    expect(id in world.stores.playerTag).toBe(true);
  });

  it.each(["won", "lost"] as const)("resets everything but the level and score from %s", async (outcome) => {
    spawnPlayer();
    enemyTag[world.createEntity()] = true;
    world.projectilePool.push(world.createEntity());
    const state = createGameState(world);
    state.score = 50;
    state.player.isAttacking = true;
    state.camera.x = 900;
    state.joystick.touchId = 1;
    state.joystick.active = true;
    state.joystick.dir.right = true;
    state.fireButton = { touchId: 2, active: true };
    endGame(state, outcome);

    await enterNextLevel(state, buildWorld);

    expect(state.world).not.toBe(world);
    const entry = outcome === "won" ? { level: 1, score: 50 } : { level: 0, score: 0 };
    expect(state).toEqual(createGameState(state.world, "playing", entry));
    expect(Object.keys(state.world.stores.playerTag)).toEqual(["0"]);
    expect(state.world.stores.enemyTag).toEqual({});
    expect(state.world.projectilePool).toEqual([]);
  });

  it("stays in loading, with the old World, until the new one is ready", async () => {
    const state = endedState("lost");
    state.score = 30;
    const next = new World(3200);
    let finish = (): void => {};
    const pending = enterNextLevel(
      state,
      () => new Promise<World>((resolve) => { finish = () => resolve(next); }),
    );

    await Promise.resolve();
    expect(state.phase).toBe("loading");
    expect(state.outcome).toBe("lost");
    expect(state.world).toBe(world);
    expect(state.score).toBe(30);

    finish();
    await pending;
    expect(state.phase).toBe("playing");
    expect(state.world).toBe(next);
  });

  it("builds once for two immediate calls", async () => {
    const state = endedState("won");
    const spy = vi.fn(buildWorld);

    await Promise.all([enterNextLevel(state, spy), enterNextLevel(state, spy)]);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(Object.keys(state.world.stores.playerTag)).toHaveLength(1);
  });

  it("leaves one player after three restarts in a row", async () => {
    spawnPlayer();
    const state = createGameState(world);

    for (let i = 0; i < 3; i++) {
      endGame(state, "lost");
      await enterNextLevel(state, buildWorld);
    }

    expect(Object.keys(state.world.stores.playerTag)).toHaveLength(1);
  });

  it("loses nothing if the build fails, and can be retried", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    spawnPlayer();
    const state = endedState("won");
    state.score = 30;
    state.camera.x = 900;
    const before = { ...state };
    // Fails part-way through.
    const failing = (): Promise<World> => {
      spawnPlayer(new World(3200));
      return Promise.reject(new Error("decode failed"));
    };

    await enterNextLevel(state, failing);
    expect(state.phase).toBe("won");
    expect(state).toEqual({ ...before, loadFailed: true });
    expect(state.world).toBe(world);
    expect(Object.keys(world.stores.playerTag)).toHaveLength(1);

    await enterNextLevel(state, buildWorld);
    expect(state.phase).toBe("playing");
    expect(Object.keys(state.world.stores.playerTag)).toHaveLength(1);
  });
});

describe("levels and score", () => {
  const LAST = LEVELS.length - 1;

  // Ends the level with `score` and leaves the end screen.
  async function finish(
    state: GameState,
    outcome: GameOutcome,
    score: number,
    build: (level: number) => Promise<World> = buildWorld,
  ): Promise<void> {
    state.score = score;
    endGame(state, outcome);
    await enterNextLevel(state, build);
  }

  it("goes through the levels with the score, then starts again from nothing", async () => {
    const state = createGameState(world);
    const build = vi.fn(buildWorld);
    for (let level = 1; level <= LAST; level++) {
      await finish(state, "won", level * 10, build);
      expect(build).toHaveBeenLastCalledWith(level);
      expect(state).toMatchObject({ level, score: level * 10, phase: "playing" });
    }

    await finish(state, "won", 500, build);
    expect(build).toHaveBeenLastCalledWith(0);
    expect(state).toMatchObject({ level: 0, score: 0, entryScore: 0 });
  });

  it("repeats the level after a loss, with the score it was entered with", async () => {
    const state = createGameState(world);
    await finish(state, "won", 40);
    const build = vi.fn(buildWorld);
    for (const score of [70, 40, 90]) {
      await finish(state, "lost", score, build);
      expect(build).toHaveBeenLastCalledWith(1);
      expect(state).toMatchObject({ level: 1, score: 40 });
    }
  });

  it.each([
    ["won", { level: 1, score: 70 }],
    ["lost", { level: 0, score: 0 }],
  ] as const)("goes to the same place after failed loads when %s", async (outcome, entry) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const state = createGameState(world);
    const failing = vi.fn(() => Promise.reject(new Error("offline")));
    await finish(state, outcome, 70, failing);
    await enterNextLevel(state, failing);
    expect(state).toMatchObject({ level: 0, score: 70, loadFailed: true });
    expect(failing.mock.calls).toEqual([[entry.level], [entry.level]]);

    const retry = enterNextLevel(state, buildWorld);
    expect(state.loadFailed).toBe(false);
    await retry;
    expect(state).toMatchObject({ ...entry, phase: "playing", loadFailed: false });

    await finish(state, "lost", 999);
    expect(state).toMatchObject(entry);
  });
});

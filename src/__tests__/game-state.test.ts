import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHARACTER_ANIMATIONS } from "../config";
import {
  createEntity,
  enemyTag,
  input,
  playerTag,
  projectilePool,
  resetStores,
  sprite,
  velocity,
} from "../ecs/stores";
import {
  createGameState,
  endGame,
  resolveOutcome,
  restartGame,
} from "../game-state";
import type { GameOutcome, GameState } from "../types";

function spawnPlayer(): number {
  const id = createEntity();
  playerTag[id] = true;
  input[id] = { left: false, right: false, up: false };
  velocity[id] = { x: 0, y: 0 };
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

function respawn(): Promise<void> {
  spawnPlayer();
  return Promise.resolve();
}

function endedState(outcome: GameOutcome): GameState {
  const state = createGameState();
  endGame(state, outcome);
  return state;
}

beforeEach(() => {
  resetStores();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveOutcome", () => {
  it.each([
    [false, false, null],
    [true, false, "lost"],
    [false, true, "won"],
    [true, true, "won"],
  ])("playerDied=%s, bossDied=%s → %s", (playerDied, bossDied, expected) => {
    expect(resolveOutcome({ playerDied, bossDied })).toBe(expected);
  });
});

describe("createGameState", () => {
  it("returns fresh nested objects each call", () => {
    const a = createGameState();
    const b = createGameState();

    expect(a).toEqual(b);
    expect(a.player).not.toBe(b.player);
    expect(a.boss).not.toBe(b.boss);
    expect(a.camera).not.toBe(b.camera);
    expect(a.joystick).not.toBe(b.joystick);
    expect(a.joystick.dir).not.toBe(b.joystick.dir);
    expect(a.fireButton).not.toBe(b.fireButton);
  });
});

describe("endGame", () => {
  it.each(["won", "lost"] as const)("stops the player when %s", (outcome) => {
    const id = spawnPlayer();
    input[id] = { left: true, right: true, up: true };
    velocity[id] = { x: 3, y: -5 };
    const state = createGameState();
    state.player.isMoving = true;

    endGame(state, outcome);

    expect(state.phase).toBe(outcome);
    expect(state.player.isMoving).toBe(false);
    expect(input[id]).toEqual({ left: false, right: false, up: false });
    expect(velocity[id]).toEqual({ x: 0, y: -5 });
  });

  it("starts the death animation at frame 0 on a loss", () => {
    const id = spawnPlayer();
    sprite[id].currentFrame = 3;

    endGame(createGameState(), "lost");

    expect(sprite[id].currentAnimation).toBe("death");
    expect(sprite[id].currentFrame).toBe(0);
  });

  it("leaves the animation alone on a win", () => {
    const id = spawnPlayer();

    endGame(createGameState(), "won");

    expect(sprite[id].currentAnimation).toBe("idle");
  });

  it("does not throw without a player", () => {
    expect(() => endGame(createGameState(), "lost")).not.toThrow();
  });
});

describe("restartGame", () => {
  it.each(["playing", "restarting"] as const)("does nothing while %s", async (phase) => {
    const id = spawnPlayer();
    const state = createGameState();
    state.phase = phase;
    state.score = 30;
    const spy = vi.fn(respawn);

    await restartGame(state, spy);

    expect(spy).not.toHaveBeenCalled();
    expect(state.phase).toBe(phase);
    expect(state.score).toBe(30);
    expect(id in playerTag).toBe(true);
  });

  it.each(["won", "lost"] as const)("resets everything from %s", async (outcome) => {
    spawnPlayer();
    enemyTag[createEntity()] = true;
    projectilePool.push(createEntity());
    const state = createGameState();
    state.score = 50;
    state.player.isAttacking = true;
    state.boss = { elapsed: 200, frame: 1 };
    state.camera.x = 900;
    state.joystick.touchId = 1;
    state.joystick.active = true;
    state.joystick.dir.right = true;
    state.fireButton = { touchId: 2, active: true };
    endGame(state, outcome);

    await restartGame(state, respawn);

    expect(state).toEqual(createGameState());
    expect(Object.keys(playerTag)).toEqual(["0"]);
    expect(enemyTag).toEqual({});
    expect(projectilePool).toEqual([]);
  });

  it("stays in restarting until respawn resolves", async () => {
    const state = endedState("lost");
    let finish = (): void => {};
    const pending = restartGame(
      state,
      () => new Promise<void>((resolve) => { finish = resolve; }),
    );

    await Promise.resolve();
    expect(state.phase).toBe("restarting");

    finish();
    await pending;
    expect(state.phase).toBe("playing");
  });

  it("respawns once for two immediate calls", async () => {
    const state = endedState("won");
    const spy = vi.fn(respawn);

    await Promise.all([restartGame(state, spy), restartGame(state, spy)]);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(Object.keys(playerTag)).toHaveLength(1);
  });

  it("leaves one player after three restarts in a row", async () => {
    spawnPlayer();
    const state = createGameState();

    for (let i = 0; i < 3; i++) {
      endGame(state, "lost");
      await restartGame(state, respawn);
    }

    expect(Object.keys(playerTag)).toHaveLength(1);
  });

  it("goes back to the outcome if respawn fails, and can be retried", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const state = endedState("won");
    // Fails part-way, leaving a half-built level behind.
    const failing = (): Promise<void> => {
      spawnPlayer();
      return Promise.reject(new Error("decode failed"));
    };

    await restartGame(state, failing);
    expect(state.phase).toBe("won");

    await restartGame(state, respawn);
    expect(state.phase).toBe("playing");
    expect(Object.keys(playerTag)).toHaveLength(1);
  });
});

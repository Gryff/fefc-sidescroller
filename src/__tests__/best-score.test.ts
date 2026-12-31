import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bestForNewRun, recordScore } from "../best-score";
import { LEVELS } from "../config";
import { World } from "../ecs/world";
import { createGameState, endGame, enterNextLevel } from "../game-state";
import type { GameOutcome, GameState } from "../types";

const KEY = "fefc-best-score";
let saved: Map<string, string>;

beforeEach(() => {
  saved = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const openPage = (): GameState =>
  createGameState(new World(3200), "playing", undefined, bestForNewRun());

function end(state: GameState, outcome: GameOutcome, score: number) {
  state.score = score;
  endGame(state, outcome);
  recordScore(state);
  return { best: state.best.score, beaten: state.best.beaten };
}

const next = (state: GameState): Promise<void> =>
  enterNextLevel(state, () => Promise.resolve(new World(3200)));

describe("saved best score", () => {
  it.each([null, "", "0", "-5", "1.5", "1e9", "007", " 7", "NaN", "Infinity", "null", "{}", "9999999"])(
    "counts %j as none",
    (junk) => {
      if (junk !== null) saved.set(KEY, junk);
      expect(bestForNewRun()).toEqual({ score: 0, toBeat: 0, beaten: false });
    },
  );

  it.each(["won", "lost"] as const)("is there again on the next visit when %s", (outcome) => {
    end(openPage(), outcome, 70);
    expect(saved.get(KEY)).toBe("70");
    expect(openPage().best.score).toBe(70);
  });

  it("holds until the page is closed when storage is blocked", async () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    const state = openPage();
    expect(end(state, "lost", 30)).toEqual({ best: 30, beaten: false });
    await next(state);
    expect(end(state, "lost", 40)).toEqual({ best: 40, beaten: true });
  });

  it("keeps a higher one saved by another tab", () => {
    saved.set(KEY, "50");
    const state = openPage();
    saved.set(KEY, "120");
    expect(end(state, "won", 80)).toEqual({ best: 120, beaten: false });
    expect(saved.get(KEY)).toBe("120");
  });
});

describe("beating the best score", () => {
  it("claims nothing in a first run, however far it goes", async () => {
    const state = openPage();
    expect(end(state, "won", 40)).toEqual({ best: 40, beaten: false });
    await next(state);
    expect(end(state, "lost", 70)).toEqual({ best: 70, beaten: false });
    await next(state);
    expect(state.score).toBe(40);
    expect(end(state, "won", 90)).toEqual({ best: 90, beaten: false });
  });

  it("claims nothing for a score of 0", () => {
    expect(end(openPage(), "lost", 0)).toEqual({ best: 0, beaten: false });
    expect(saved.size).toBe(0);
  });

  it("takes more than the same score", () => {
    saved.set(KEY, "50");
    expect(end(openPage(), "won", 50)).toEqual({ best: 50, beaten: false });
    expect(end(openPage(), "won", 60)).toEqual({ best: 60, beaten: true });
  });

  it("is claimed again in the same run only for a still higher score", async () => {
    saved.set(KEY, "30");
    const state = openPage();
    expect(end(state, "won", 50)).toEqual({ best: 50, beaten: true });
    await next(state);
    expect(end(state, "lost", 50)).toEqual({ best: 50, beaten: false });
    await next(state);
    expect(end(state, "lost", 90)).toEqual({ best: 90, beaten: true });
    await next(state);
    expect(state.score).toBe(50);
    // Above the best score this run began with, but not the best any more.
    expect(end(state, "won", 80)).toEqual({ best: 90, beaten: false });
  });

  it.each([
    ["a loss in level 1", 0, "lost"],
    ["winning the last level", LEVELS.length - 1, "won"],
  ] as const)("is possible in the run after %s", async (_, level, outcome) => {
    const state = openPage();
    state.level = level;
    end(state, outcome, 40);
    await next(state);
    expect(state).toMatchObject({ level: 0, score: 0 });
    expect(end(state, "lost", 50)).toEqual({ best: 50, beaten: true });
  });

  it("survives a level that does not load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    saved.set(KEY, "30");
    const state = openPage();
    end(state, "won", 50);
    await enterNextLevel(state, () => Promise.reject(new Error("offline")));
    expect(state.best).toMatchObject({ score: 50, beaten: true });
  });
});

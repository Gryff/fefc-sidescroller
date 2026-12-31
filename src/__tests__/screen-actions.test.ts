import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameAudio } from "../audio";
import { World } from "../ecs/world";
import { createGameState } from "../game-state";
import { setupAutoPause } from "../input/auto-pause";
import { createScreenActions, type ScreenActions } from "../screen-actions";
import type { GameState } from "../types";

let state: GameState;
let actions: ScreenActions;
let calls: string[]; // what the sound was told, in order
let win: EventTarget;
let doc: EventTarget & { hidden: boolean; hasFocus: () => boolean };
let buildWorld: () => Promise<World>;

const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);

  calls = [];
  const audio = {
    playMusic: (name: string) => calls.push(name),
    resume: () => calls.push("resume"),
    suspend: () => calls.push("suspend"),
  } as unknown as GameAudio;
  state = createGameState(new World(3200), "start");
  buildWorld = () => Promise.resolve(new World(3200));
  actions = createScreenActions(state, audio, () => buildWorld());
  setupAutoPause(actions);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("screen actions", () => {
  it("starts, pauses and resumes, with the sound", () => {
    actions.advance();
    expect(state.phase).toBe("playing");
    actions.advance(); // nothing to do during play
    expect(state.phase).toBe("playing");
    actions.pause();
    expect(state.phase).toBe("paused");
    actions.advance();
    expect(state.phase).toBe("playing");
    expect(calls).toEqual(["level", "suspend", "resume"]);
  });

  it.each(["won", "lost"] as const)("enters the next level from %s", async (phase) => {
    state.phase = phase;
    actions.advance();
    expect(state.phase).toBe("loading");
    actions.advance();
    await settle();
    expect(state.phase).toBe("playing");
    expect(calls).toEqual(["level"]);
  });

  it("starts no music if the restart fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    buildWorld = () => Promise.reject(new Error("decode failed"));
    state.phase = "lost";
    actions.advance();
    await settle();
    expect(state.phase).toBe("lost");
    expect(calls).toEqual([]);
  });

  it.each([
    ["hidden", { hidden: true }],
    ["out of focus", { hasFocus: () => false }],
  ])("ends a restart paused if the page is %s by then", async (_, fields) => {
    state.phase = "lost";
    actions.advance();
    Object.assign(doc, fields);
    await settle();
    expect(state.phase).toBe("paused");
    expect(calls).toEqual(["level", "suspend"]);
  });
});

describe("leaving the page", () => {
  const leave = {
    blur: () => win.dispatchEvent(new Event("blur")),
    hide: () => {
      doc.hidden = true;
      doc.dispatchEvent(new Event("visibilitychange"));
    },
  };

  it.each(["blur", "hide"] as const)("pauses on %s, and not again on return", (how) => {
    state.phase = "playing";
    leave[how]();
    expect(state.phase).toBe("paused");

    doc.hidden = false;
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(state.phase).toBe("paused");
    actions.advance();
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(state.phase).toBe("playing");
  });

  it.each(["start", "paused", "won", "lost", "loading"] as const)(
    "leaves the %s screen alone",
    (phase) => {
      state.phase = phase;
      leave.blur();
      leave.hide();
      expect(state.phase).toBe(phase);
      expect(calls).toEqual([]);
    },
  );
});

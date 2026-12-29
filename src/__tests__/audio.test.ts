import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAudio } from "../audio";

class FakeParam {
  value = 1;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  setTargetAtTime = vi.fn();
}

class FakeNode {
  gain = new FakeParam();
  connect<T>(target: T): T {
    return target;
  }
}

class FakeSource extends FakeNode {
  // The url the sound was fetched from: see the fetch and decode stubs.
  buffer: string | null = null;
  loop = false;
  start = vi.fn();
  stop = vi.fn();
}

class FakeContext {
  state = "running";
  currentTime = 10;
  destination = {};
  sources: FakeSource[] = [];
  gains: FakeNode[] = [];
  resume = vi.fn(() => Promise.resolve());
  suspend = vi.fn(() => Promise.resolve());
  createDynamicsCompressor = () => new FakeNode();
  createGain = () => {
    const node = new FakeNode();
    this.gains.push(node);
    return node;
  };
  createBufferSource = () => {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  };
  decodeAudioData = (data: string) =>
    data.startsWith("bad:")
      ? Promise.reject(new Error("cannot decode"))
      : Promise.resolve(data);

  played = () => this.sources.map((source) => source.buffer);
  master = () => this.gains[0].gain;
}

const SHOOT = "/audio/shoot.wav";
const COIN = "/audio/coin.wav";
const LEVEL = "/audio/level-1.wav";
const WIN = "/audio/win.wav";
const LOSE = "/audio/lose.wav";

let ctx: FakeContext;
let saved: Map<string, string>;
let fetchSound: (url: string) => Promise<unknown>;

const response = (body: string) => ({
  ok: true,
  arrayBuffer: () => Promise.resolve(body),
});
// Lets every pending promise settle.
const settle = () => new Promise((resolve) => setTimeout(resolve));

async function loadedAudio() {
  const audio = createAudio();
  await settle();
  return audio;
}

beforeEach(() => {
  ctx = new FakeContext();
  saved = new Map();
  fetchSound = (url) => Promise.resolve(response(url));
  // A constructor that returns an object: `new AudioContext()` gives `ctx`.
  vi.stubGlobal("AudioContext", function () {
    return ctx;
  });
  vi.stubGlobal("fetch", (url: string) => fetchSound(url));
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("without a usable AudioContext", () => {
  it.each([
    ["missing", undefined],
    [
      "throwing",
      function () {
        throw new Error("no device");
      },
    ],
  ])("%s: every method is safe and mute still toggles", (_, constructor) => {
    vi.stubGlobal("AudioContext", constructor);

    const audio = createAudio();
    audio.playSfx("shoot");
    audio.playMusic("level");
    audio.resume();
    audio.suspend();
    audio.toggleMuted();

    expect(audio.isMuted()).toBe(true);
    expect(saved.get("fefc-muted")).toBe("1");
    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});

describe("loading", () => {
  it.each([
    ["a failed fetch", () => Promise.reject(new Error("offline"))],
    ["an error status", () => Promise.resolve({ ...response(""), ok: false })],
    ["a failed decode", () => Promise.resolve(response("bad:html"))],
  ])("%s silences only that sound", async (_, fail) => {
    fetchSound = (url) =>
      url === SHOOT ? fail() : Promise.resolve(response(url));
    const audio = await loadedAudio();

    audio.playSfx("shoot");
    audio.playSfx("coin");

    expect(ctx.played()).toEqual([COIN]);
    expect(console.warn).toHaveBeenCalledTimes(1);
  });
});

describe("playSfx", () => {
  it("plays nothing while suspended", async () => {
    const audio = await loadedAudio();
    ctx.state = "suspended";

    audio.playSfx("shoot");

    expect(ctx.sources).toHaveLength(0);
  });

  it("drops a repeat within 80 ms and plays a later one", async () => {
    const audio = await loadedAudio();

    audio.playSfx("shoot");
    ctx.currentTime += 0.07;
    audio.playSfx("shoot");
    expect(ctx.sources).toHaveLength(1);

    ctx.currentTime += 0.02;
    audio.playSfx("shoot");
    expect(ctx.sources).toHaveLength(2);
  });

  it("does not let one sound block another", async () => {
    const audio = await loadedAudio();

    audio.playSfx("shoot");
    audio.playSfx("coin");

    expect(ctx.played()).toEqual([SHOOT, COIN]);
  });
});

describe("playMusic", () => {
  it("starts once loaded when called before", async () => {
    const audio = createAudio();
    audio.playMusic("level");
    expect(ctx.sources).toHaveLength(0);

    await settle();

    expect(ctx.played()).toEqual([LEVEL]);
    expect(ctx.sources[0].start).toHaveBeenCalledTimes(1);
  });

  it("starts only the last track requested while loading", async () => {
    const audio = createAudio();
    audio.playMusic("level");
    audio.playMusic("won");

    await settle();

    expect(ctx.played()).toEqual([WIN]);
  });

  it("starts while the context is suspended, to be heard on resume", async () => {
    const audio = await loadedAudio();
    ctx.state = "suspended";

    audio.playMusic("level");

    expect(ctx.played()).toEqual([LEVEL]);
  });

  it("fades out and stops the previous track", async () => {
    const audio = await loadedAudio();
    audio.playMusic("level");
    audio.playMusic("lost");

    const [level, lost] = ctx.sources;
    expect(level.stop).toHaveBeenCalledWith(ctx.currentTime + 0.15);
    expect(ctx.gains[1].gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0,
      ctx.currentTime + 0.15,
    );
    expect(lost.stop).not.toHaveBeenCalled();
  });

  it("stops the previous track even if the new one is not loaded", async () => {
    fetchSound = (url) =>
      url === WIN ? new Promise(() => {}) : Promise.resolve(response(url));
    const audio = await loadedAudio();
    audio.playMusic("level");

    audio.playMusic("won");

    expect(ctx.played()).toEqual([LEVEL]);
    expect(ctx.sources[0].stop).toHaveBeenCalledTimes(1);
  });

  it("loops the level music but not the jingles", async () => {
    const audio = await loadedAudio();
    audio.playMusic("level");
    audio.playMusic("won");
    audio.playMusic("lost");

    expect(ctx.sources.map(({ buffer, loop }) => [buffer, loop])).toEqual([
      [LEVEL, true],
      [WIN, false],
      [LOSE, false],
    ]);
  });
});

describe("resume", () => {
  // Vitest fails the run on an unhandled rejection.
  it("ignores a rejection and tries again on the next call", async () => {
    const audio = await loadedAudio();
    ctx.resume.mockRejectedValueOnce(new Error("not allowed"));

    audio.resume();
    await settle();
    audio.resume();

    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });

  it("does not trust a running state", async () => {
    const audio = await loadedAudio();
    audio.suspend(); // still pending, so `state` reads "running"
    audio.resume();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
  });
});

describe("mute", () => {
  it.each([
    ["1", true, 0],
    ["0", false, 1],
    [null, false, 1],
  ])("starts from the saved value %s", (value, muted, gain) => {
    if (value !== null) saved.set("fefc-muted", value);

    expect(createAudio().isMuted()).toBe(muted);
    expect(ctx.master().value).toBe(gain);
  });

  it("changes the master gain and saves, without stopping the music", async () => {
    const audio = await loadedAudio();
    audio.playMusic("level");

    audio.toggleMuted();
    expect(audio.isMuted()).toBe(true);
    expect(ctx.master().setTargetAtTime.mock.lastCall?.[0]).toBe(0);
    expect(saved.get("fefc-muted")).toBe("1");

    audio.toggleMuted();
    expect(audio.isMuted()).toBe(false);
    expect(ctx.master().setTargetAtTime.mock.lastCall?.[0]).toBe(1);
    expect(saved.get("fefc-muted")).toBe("0");

    expect(ctx.sources[0].stop).not.toHaveBeenCalled();
  });

  it("works when localStorage throws", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });

    const audio = createAudio();
    expect(audio.isMuted()).toBe(false);
    audio.toggleMuted();
    expect(audio.isMuted()).toBe(true);
  });
});

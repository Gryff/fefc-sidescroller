import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameAudio } from "../audio";
import { setupAudioControls } from "../input/audio-controls";

let win: EventTarget;
let doc: EventTarget & { hidden: boolean };
let button: EventTarget & { textContent: string };
let audio: ReturnType<typeof fakeAudio>;
let paused: boolean;

function fakeAudio(muted: boolean) {
  return {
    playSfx: vi.fn(),
    playMusic: vi.fn(),
    resume: vi.fn(),
    suspend: vi.fn(),
    isMuted: () => muted,
    toggleMuted: vi.fn(() => {
      muted = !muted;
    }),
  } satisfies GameAudio;
}

function setup(muted = false): void {
  audio = fakeAudio(muted);
  setupAudioControls(
    audio,
    button as unknown as HTMLButtonElement,
    () => paused,
  );
}

function send(target: EventTarget, type: string, fields: object = {}): Event {
  const event = new Event(type, { cancelable: true });
  target.dispatchEvent(Object.assign(event, fields));
  return event;
}

beforeEach(() => {
  paused = false;
  win = new EventTarget();
  doc = Object.assign(new EventTarget(), { hidden: false });
  button = Object.assign(new EventTarget(), { textContent: "" });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", doc);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("unlocking", () => {
  it.each(["keydown", "touchend", "click"])("resumes on every %s", (type) => {
    setup();
    send(win, type, { key: "a" });
    send(win, type, { key: "a" });
    expect(audio.resume).toHaveBeenCalledTimes(2);
  });

  it.each(["keydown", "touchend", "click"])(
    "stays quiet on a %s while paused",
    (type) => {
      setup();
      paused = true;
      send(win, type, { key: "a" });
      expect(audio.resume).not.toHaveBeenCalled();
      paused = false;
      send(win, type, { key: "a" });
      expect(audio.resume).toHaveBeenCalledTimes(1);
    },
  );
});

describe("page visibility", () => {
  it("suspends when hidden and resumes when shown", () => {
    setup();
    expect(audio.suspend).not.toHaveBeenCalled();

    doc.hidden = true;
    send(doc, "visibilitychange");
    expect(audio.suspend).toHaveBeenCalledTimes(1);
    expect(audio.resume).not.toHaveBeenCalled();

    doc.hidden = false;
    send(doc, "visibilitychange");
    expect(audio.resume).toHaveBeenCalledTimes(1);
  });

  it("stays quiet when shown again while paused", () => {
    setup();
    paused = true;
    send(doc, "visibilitychange");
    expect(audio.resume).not.toHaveBeenCalled();
  });

  it("suspends at once if the page starts hidden", () => {
    doc.hidden = true;
    setup();
    expect(audio.suspend).toHaveBeenCalledTimes(1);
  });
});

describe("mute", () => {
  it("shows the saved state at startup", () => {
    setup(true);
    expect(button.textContent).toBe("Sound off");
  });

  it.each(["m", "M"])("toggles once per press of %s", (key) => {
    setup();
    send(win, "keydown", { key });
    expect(audio.toggleMuted).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe("Sound off");
    send(win, "keydown", { key });
    expect(button.textContent).toBe("Sound on");
  });

  it.each([
    ["a repeat", { repeat: true }],
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Alt", { altKey: true }],
    ["another key", { key: "n" }],
  ])("ignores M with %s", (_, fields) => {
    setup();
    send(win, "keydown", { key: "m", ...fields });
    expect(audio.toggleMuted).not.toHaveBeenCalled();
  });

  it("toggles when the button is pressed, without taking focus", () => {
    setup();
    const event = send(button, "pointerdown", { button: 0 });
    expect(audio.toggleMuted).toHaveBeenCalledTimes(1);
    expect(button.textContent).toBe("Sound off");
    expect(event.defaultPrevented).toBe(true);
  });

  it("ignores the right mouse button", () => {
    setup();
    send(button, "pointerdown", { button: 2 });
    expect(audio.toggleMuted).not.toHaveBeenCalled();
  });
});

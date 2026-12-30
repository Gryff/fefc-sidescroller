import { describe, expect, it } from "vitest";
import { isRestartKey } from "../input/keyboard";

describe("isRestartKey", () => {
  it.each(["Enter", "NumpadEnter"])("accepts %s", (code) => {
    expect(isRestartKey(code, false)).toBe(true);
  });

  it.each(["Enter", "NumpadEnter"])("rejects a repeated %s", (code) => {
    expect(isRestartKey(code, true)).toBe(false);
  });

  it.each(["Space", "KeyR"])("rejects %s", (code) => {
    expect(isRestartKey(code, false)).toBe(false);
  });
});

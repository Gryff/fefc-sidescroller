import { describe, expect, it } from "vitest";
import { FIRE_BUTTON, JOYSTICK } from "../config";
import { isInRect, overlayLayout, type ButtonRect } from "../rendering/overlay";

function overlaps(a: ButtonRect, b: ButtonRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

describe("overlayLayout", () => {
  it.each([
    [320, 568],
    [568, 320],
    [768, 1024],
    [1920, 1080],
  ])("keeps the button on screen and clear of the controls at %ix%i", (width, height) => {
    const { button } = overlayLayout(width, height);

    expect(button.x).toBeGreaterThanOrEqual(0);
    expect(button.y).toBeGreaterThanOrEqual(0);
    expect(button.x + button.width).toBeLessThanOrEqual(width);
    expect(button.y + button.height).toBeLessThanOrEqual(height);

    const joystick = {
      x: JOYSTICK.margin,
      y: height - JOYSTICK.margin - JOYSTICK.size,
      width: JOYSTICK.size,
      height: JOYSTICK.size,
    };
    const fire = {
      x: width - FIRE_BUTTON.margin - FIRE_BUTTON.size,
      y: height - FIRE_BUTTON.margin - FIRE_BUTTON.size,
      width: FIRE_BUTTON.size,
      height: FIRE_BUTTON.size,
    };
    expect(overlaps(button, joystick)).toBe(false);
    expect(overlaps(button, fire)).toBe(false);
  });
});

describe("isInRect", () => {
  const rect = { x: 10, y: 20, width: 100, height: 50 };

  it("accepts points inside", () => {
    expect(isInRect(60, 45, rect)).toBe(true);
  });

  it.each([
    [9, 45],
    [111, 45],
    [60, 19],
    [60, 71],
  ])("rejects (%i, %i) outside", (x, y) => {
    expect(isInRect(x, y, rect)).toBe(false);
  });
});

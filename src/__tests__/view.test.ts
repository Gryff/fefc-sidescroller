/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { COLLIDER_SIZE, HEALTH_BAR, PHYSICS, PLAYER } from "../config";
import type { LevelData } from "../level/level-schema";
import { computeView } from "../rendering/view";

const levels = import.meta.glob<LevelData>("../../public/levels/*.json", {
  eager: true,
  import: "default",
});

describe("computeView", () => {
  it("shows the level at its own size in a tall enough window", () => {
    expect(computeView(1280, 720)).toEqual({
      width: 1280,
      height: 720,
      zoom: 1,
      worldWidth: 1280,
      groundY: 520,
    });
  });

  it("shows more of the level in a short window, at a smaller size", () => {
    const view = computeView(568, 255);
    expect(view.zoom).toBe(0.5);
    expect(view.worldWidth).toBe(1136);
    expect(view.groundY).toBe(310);
  });

  it("stays finite when the window has no size", () => {
    for (const value of Object.values(computeView(0, 0))) {
      expect(Number.isFinite(value)).toBe(true);
    }
  });

  it.each(Object.entries(levels))(
    "fits a jump from the highest platform of %s in any window",
    (_file, level) => {
      const highestTop = Math.min(
        ...level.entities.map((e) =>
          e.type === "platform" ? e.y - e.height / 2 : 0,
        ),
      );
      const jumpHeight = PLAYER.jumpStrength ** 2 / (2 * PHYSICS.gravity);
      const topOfBar =
        highestTop -
        jumpHeight -
        COLLIDER_SIZE.PLAYER.height -
        COLLIDER_SIZE.PLAYER.feetBelow -
        HEALTH_BAR.marginAboveCollider -
        HEALTH_BAR.height;
      for (const height of [320, 390, 600, 720]) {
        expect(computeView(568, height).groundY + topOfBar).toBeGreaterThan(0);
      }
    },
  );
});

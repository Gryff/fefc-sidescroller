import { beforeEach, describe, expect, it } from "vitest";
import { CHARACTER_ANIMATIONS } from "../config";
import { resetStores, sprite } from "../ecs/stores";
import { setAnimation, updateSpriteAnimation } from "../systems/sprite-animation";

describe("updateSpriteAnimation", () => {
  beforeEach(() => {
    resetStores();
  });

  it("stops the death animation on its last frame", () => {
    sprite[0] = {
      image: {} as HTMLImageElement,
      width: 80,
      height: 64,
      frameCount: 5,
      currentFrame: 0,
      animations: CHARACTER_ANIMATIONS,
      currentAnimation: "idle",
    };
    const { frameCount, frameDuration } = CHARACTER_ANIMATIONS.death;
    setAnimation(0, "death");

    for (let i = 0; i < frameCount - 1; i++) updateSpriteAnimation(frameDuration);
    expect(sprite[0].currentFrame).toBe(frameCount - 1);

    for (let i = 0; i < frameCount; i++) updateSpriteAnimation(frameDuration);
    expect(sprite[0].currentFrame).toBe(frameCount - 1);
  });
});

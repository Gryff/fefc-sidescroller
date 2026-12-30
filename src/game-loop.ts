import type { GameAssets, GameContext, GameState } from "./types";
import { soundFor } from "./game-events";
import type { GameEvent } from "./game-events";
import { resolveOutcome } from "./game-phase";
import { endGame } from "./game-state";
import { applyJoystickInput } from "./input/touch";
import { render } from "./rendering/renderer";
import { updateCollision } from "./systems/collision";
import { updateEnemyAI } from "./systems/enemy-ai";
import { updateFiring } from "./systems/firing";
import { updatePlayerInput } from "./systems/player-input";
import { updateMovement } from "./systems/movement";
import { updatePlayerAnimation } from "./systems/player-animation";
import { updateSpriteAnimation } from "./systems/sprite-animation";
import { updateProjectiles } from "./systems/projectile";
import { updateHealthDamage } from "./systems/health-damage";
import { updateInvulnerability } from "./systems/invulnerability";
import { updatePickups } from "./systems/pickups";
import { updateCamera } from "./systems/camera";

// Cap delta to prevent a huge jump after the tab is backgrounded.
const MAX_DELTA_MS = 100;

// One tick, while playing or after the end. The phase only changes in the last
// step, so every step before it sees the phase the tick started with.
function update(
  delta: number,
  gameCtx: GameContext,
  state: GameState,
): void {
  const { canvas, isTouchDevice, audio } = gameCtx;
  const playing = state.phase === "playing";
  const events: GameEvent[] = [];

  // Input. After the end a held joystick is ignored, and the input cleared by
  // endGame stops the player. Firing comes first: a shot starts where the player
  // was drawn, in the direction they faced.
  if (playing) applyJoystickInput(state.joystick, isTouchDevice);
  events.push(...updateFiring(state.player, gameCtx.projectileSpriteTemplate));
  updatePlayerInput(state.player);

  // Movement & physics. These keep running after the game ends, so a player
  // killed in mid-air still falls.
  updateEnemyAI();
  events.push(...updateMovement(state.player, delta));
  updateProjectiles(state.camera.x, canvas.width);

  // Always counts down, or a player who wins during i-frames could stay hidden
  // by the blink.
  updateInvulnerability(delta);

  // Collision detection & reactions. Off after the end, so health, score and
  // the outcome are final.
  if (playing) {
    updateCollision();
    events.push(...updateHealthDamage(), ...updatePickups());
  }

  // Animation. A lost game keeps the death animation set by endGame.
  if (state.phase !== "lost") updatePlayerAnimation(state.player, delta);
  // Note: updateSpriteAnimation takes raw delta (ms), not normalised dt,
  // because AnimationDef.frameDuration is specified in milliseconds.
  updateSpriteAnimation(delta);

  // Camera
  updateCamera(state.camera, canvas.width);

  // Reactions to what happened. Each sound plays at most once per tick.
  for (const event of events) {
    if (event.type === "pickup" && event.kind === "coin") {
      state.score += event.value;
    }
  }
  for (const sound of new Set(events.map(soundFor))) audio.playSfx(sound);

  // Phase change. After the animation step, which would replace the death
  // animation.
  const outcome = resolveOutcome(events);
  if (outcome) {
    endGame(state, outcome);
    audio.playMusic(outcome);
  }
}

export function startGameLoop(
  gameCtx: GameContext,
  state: GameState,
  assets: GameAssets,
): void {
  console.log("Game initialized");

  function gameLoop(lastTimestamp?: number): void {
    requestAnimationFrame((ts) => {
      const delta =
        lastTimestamp != null ? Math.min(ts - lastTimestamp, MAX_DELTA_MS) : 0;

      // While the level respawns, leave the last frame on screen.
      if (state.phase !== "restarting") {
        update(delta, gameCtx, state);
        render(gameCtx, state, assets);
      }

      gameLoop(ts);
    });
  }

  gameLoop();
}

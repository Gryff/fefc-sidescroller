import type { GameAudio } from "./audio";
import type { Sprite } from "./components/components";
import type { World } from "./ecs/world";
import type { View } from "./rendering/view";

export interface PlayerState {
  facingRight: boolean;
  isMoving: boolean;
  isAttacking: boolean;
  attackTimer: number;
}

export interface CameraState {
  x: number;
}

export interface JoystickState {
  touchId: number | null;
  active: boolean;
  dir: { left: boolean; right: boolean; up: boolean };
}

export interface FireButtonState {
  touchId: number | null;
  active: boolean;
}

export interface GameContext {
  ctx: CanvasRenderingContext2D;
  view: View;
  projectileSpriteTemplate: Sprite[number];
  isTouchDevice: boolean;
  audio: GameAudio;
}

export type GameOutcome = "won" | "lost";
export type GamePhase = "start" | "playing" | "paused" | GameOutcome | "restarting";

export interface GameState {
  world: World;
  player: PlayerState;
  camera: CameraState;
  joystick: JoystickState;
  fireButton: FireButtonState;
  phase: GamePhase;
  // Set from the end until a restart is ready, so the overlay stays up.
  outcome: GameOutcome | null;
  score: number;
}

export interface GameAssets {
  backgroundImage: HTMLImageElement;
  joystickImage: HTMLImageElement;
}

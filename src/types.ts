import type { GameAudio } from "./audio";
import type { Sprite } from "./components/components";

export interface PlayerState {
  facingRight: boolean;
  isMoving: boolean;
  isAttacking: boolean;
  attackTimer: number;
  // Time since the player last stood on something, for the landing sound.
  airMs: number;
}

export interface BossAnimState {
  elapsed: number;
  frame: number;
}

export interface CameraState {
  x: number;
  worldWidth: number;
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
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  projectileSpriteTemplate: Sprite[number];
  isTouchDevice: boolean;
  audio: GameAudio;
}

export type GameOutcome = "won" | "lost";
export type GamePhase = "playing" | GameOutcome | "restarting";

export interface GameState {
  player: PlayerState;
  boss: BossAnimState;
  camera: CameraState;
  joystick: JoystickState;
  fireButton: FireButtonState;
  phase: GamePhase;
  score: number;
}

export interface GameAssets {
  backgroundImage: HTMLImageElement;
  joystickImage: HTMLImageElement;
}

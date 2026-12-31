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
export type GamePhase = "start" | "playing" | "paused" | GameOutcome | "loading";

export interface BestScore {
  score: number; // 0 if there is none yet
  toBeat: number; // the best score when this run began
  beaten: boolean; // by the level that just ended
}

export interface GameState {
  world: World;
  player: PlayerState;
  camera: CameraState;
  joystick: JoystickState;
  fireButton: FireButtonState;
  phase: GamePhase;
  // Set from the end until the next World is ready, so the overlay stays up.
  outcome: GameOutcome | null;
  loadFailed: boolean; // the last try to leave the end screen
  level: number; // index in LEVELS
  score: number;
  entryScore: number; // when the level began. A loss goes back to it.
  best: BestScore;
}

export interface GameAssets {
  backgroundImage: HTMLImageElement;
  joystickImage: HTMLImageElement;
}

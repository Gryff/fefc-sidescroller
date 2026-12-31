import type { AnimationMap } from "./components/components";

// In playing order. Winning the last one wins the game.
export const LEVELS = ["/levels/level-1.json", "/levels/level-2.json"] as const;

// All game constants in one place for easy tuning.
// Speed/velocity/gravity values are expressed in units-per-frame at 60fps.
// The game loop normalises delta time (dt=1.0 at 60fps) before passing it to
// each system, so these values translate correctly at any refresh rate.

export const CHARACTER_ANIMATIONS: AnimationMap = {
  idle: { row: 0, frameCount: 5, frameDuration: 150, loop: true },
  walk: { row: 1, frameCount: 8, frameDuration: 100, loop: true },
  run: { row: 2, frameCount: 8, frameDuration: 80, loop: true },
  jump: { row: 3, frameCount: 4, frameDuration: 120, loop: false },
  fall: { row: 4, frameCount: 4, frameDuration: 120, loop: false },
  attack: { row: 5, frameCount: 6, frameDuration: 100, loop: false },
  death: { row: 6, frameCount: 10, frameDuration: 120, loop: false },
};

export const PLAYER = {
  speed: 3,
  jumpStrength: -12,
  halfWidth: 32,
} as const;

export const PHYSICS = {
  gravity: 0.5,
} as const;

// Distances in world units.
export const VIEW = {
  groundOffset: 200, // from the bottom of the view up to world y = 0
  // The level is zoomed out if the window is shorter than this. Fits the health
  // bar of a player jumping from the highest platform (top at y = -65).
  minWorldHeight: 510,
} as const;

// A shorter time in the air makes no landing sound.
export const LANDING = {
  minAirMs: 100,
} as const;

export const BOSS = {
  frameDuration: 500, // ms per frame
} as const;

export const PROJECTILE = {
  speed: 8,
  damage: 1,
} as const;

// How long each lasts is the pickup's `value` in the level file.
export const POWER_UPS = {
  speedMultiplier: 1.4,
  damageMultiplier: 2,
  warningMs: 1500, // the time bar flashes for this long at the end
  flashMs: 125,
} as const;

// Pickups are drawn as shapes. Only the player's shots are donuts.
export const PICKUP_COLORS = {
  coin: "#ffc400",
  health: "#c62828",
  speed: "#1565c0",
  damage: "#e65100",
} as const;

// Active power-ups, side by side under the score. Both together end left of the
// pause button in a window 320 px wide.
export const POWER_UP_HUD = {
  x: 16,
  y: 46,
  iconSize: 24,
  barWidth: 40,
  barHeight: 8,
  gap: 4, // between icon and bar
  spacing: 8, // between power-ups
} as const;

export const JOYSTICK = {
  size: 128,
  margin: 32,
  opacity: 0.8,
  deadzone: 0.25,
} as const;

export const FIRE_BUTTON = {
  size: 96,
  margin: 32,
  opacity: 0.8,
} as const;

export const BACKGROUND = {
  sourceWidthDivisor: 3,
} as const;

export const COLLISION_LAYER = {
  PLAYER: 1 << 0, // 0b00001
  ENEMY: 1 << 1, // 0b00010
  PROJECTILE: 1 << 2, // 0b00100
  PLATFORM: 1 << 3, // 0b01000
  OBSTACLE: 1 << 4, // 0b10000
  PICKUP: 1 << 5, // 0b100000
} as const;

export const COLLISION_MASK = {
  PLAYER:
    COLLISION_LAYER.ENEMY |
    COLLISION_LAYER.PLATFORM |
    COLLISION_LAYER.OBSTACLE |
    COLLISION_LAYER.PICKUP,
  ENEMY: COLLISION_LAYER.PLAYER | COLLISION_LAYER.PROJECTILE | COLLISION_LAYER.PLATFORM,
  PROJECTILE: COLLISION_LAYER.ENEMY,
  PLATFORM: COLLISION_LAYER.PLAYER | COLLISION_LAYER.ENEMY,
  OBSTACLE: COLLISION_LAYER.PLAYER,
  PICKUP: COLLISION_LAYER.PLAYER,
} as const;

export const SPIKES = {
  sprite: "/spikes.png",
  frameWidth: 21,
  frameHeight: 21,
  scale: 3,
  // Entities rest with position.y === 0, but sprites draw centred
  // on position, so the player's feet (64px frame at scale 2) land 64px below
  // that. Spikes align their sprite bottom to that visible floor line.
  floorOffset: 64,
  // The hitbox sits above the visible tips so it overlaps the player's
  // collider, which is centred near y = 0 rather than at the drawn feet.
  collider: { width: 60, height: 40, offsetX: 0, offsetY: -12 },
} as const;

export const PICKUP_VISUAL = {
  height: 48, // a little more than is drawn, so one on the floor hovers
  // Pickups use the same visible floor line as spikes: a JSON y of 0 rests the
  // pickup on the floor; negative y floats it above ground or a platform.
  floorOffset: 64,
  collider: { width: 40, height: 40, offsetX: 0, offsetY: 0 },
} as const;

// `feetBelow` reaches the bottom of the sprite, 64 px (player) and 48 px (walker)
// below the position.
export const COLLIDER_SIZE = {
  PLAYER: { width: 40, height: 50, offsetX: 0, offsetY: 7, feetBelow: 32 },
  BOSS: { width: 60, height: 100, offsetX: 0, offsetY: 14 },
  PROJECTILE: { width: 32, height: 32, offsetX: 0, offsetY: 0 },
  WALKER: { width: 40, height: 40, offsetX: 0, offsetY: 0, feetBelow: 28 },
} as const;

export const HEALTH = {
  PLAYER: { current: 5, max: 5 },
  BOSS: { current: 10, max: 10 },
} as const;

// Post-hit invulnerability ("i-frames"). After taking contact damage the
// player is immune for `durationMs`, during which the sprite blinks on/off
// every `blinkIntervalMs` to signal the temporary safe window. Durations are in
// milliseconds (driven by raw frame delta), independent of the dt normalisation.
export const INVULNERABILITY = {
  durationMs: 1000,
  blinkIntervalMs: 90,
} as const;

export const HEALTH_BAR = {
  height: 6,
  marginAboveCollider: 8,
  backgroundColor: "#2a0a0a",
  fillColor: "#3ce03c",
  borderColor: "#000000",
  borderWidth: 1,
} as const;

// Left of the sound button, which is in index.html: 16 px
// from the right, 88 px wide and also 12 px from the top.
export const PAUSE_BUTTON = {
  size: 44,
  top: 12,
  right: 112,
} as const;

// Text screens: start, pause, win and lose. From top to bottom: a title, lines
// of text, a hint and a button.
export const OVERLAY = {
  dimColor: "rgba(0, 0, 0, 0.55)",
  titleColor: "#ffd84d",
  lostColor: "#ff4444",
  textColor: "#ffffff",
  titleMaxSize: 48,
  titleWidthRatio: 0.12,
  titleCharWidth: 0.72, // of the font size: bold capitals, a little generous
  sideMargin: 16,
  minTop: 60, // below the score, pause and sound buttons
  textSize: 18,
  lineHeight: 24,
  gap: 10, // after the title and around the hint
  buttonWidth: 200,
  buttonHeight: 56,
  buttonColor: "#2e7d32",
  buttonTextSize: 22,
} as const;

export const DEBUG_COLLIDERS = false;


import { createAnimatedSprite, createSprite } from "../components/components";
import type { Direction, PickupKind } from "../components/components";
import {
  BOSS,
  CHARACTER_ANIMATIONS,
  COLLIDER_SIZE,
  COLLISION_LAYER,
  COLLISION_MASK,
  HEALTH,
  PICKUP_VISUAL,
  SPIKES,
} from "../config";
import type { World } from "./world";

export interface BossConfig {
  sprite: string;
  x: number;
  y: number;
  health: number;
  damage: number;
  spriteWidth: number;
  spriteHeight: number;
  frameCount: number;
}

export interface WalkerConfig {
  x: number;
  y: number;
  health: number;
  damage: number;
  range: number;
  speed: number;
  direction: Direction;
}

export interface SpikeConfig {
  x: number; // world x (sprite center)
  y: number; // 0 rests on the ground, negative is up
  damage: number;
}

// Static, indestructible, walk-through-but-painful. No velocity, no health,
// no solid. A single static frame for now; animation is a follow-up.
export async function createSpike(world: World, config: SpikeConfig): Promise<void> {
  const { collider, damage, obstacleTag, position, sprite } = world.stores;
  const id = world.createEntity();

  const spikeSprite = await createSprite(
    SPIKES.sprite,
    SPIKES.frameWidth,
    SPIKES.frameHeight,
    1,
  );
  spikeSprite.scale = SPIKES.scale;
  sprite[id] = spikeSprite;

  position[id] = {
    x: config.x,
    y:
      config.y +
      SPIKES.floorOffset -
      (SPIKES.frameHeight * SPIKES.scale) / 2,
  };
  collider[id] = {
    ...SPIKES.collider,
    layer: COLLISION_LAYER.OBSTACLE,
    mask: COLLISION_MASK.OBSTACLE,
  };
  damage[id] = { amount: config.damage };
  obstacleTag[id] = true;
}

export interface PickupConfig {
  kind: PickupKind;
  value: number;
  x: number; // world x (sprite center)
  y: number; // 0 rests on the ground, negative is up
}

// Collectible. Static, no health, no velocity, no solid — it sits in the world
// until the player overlaps it, then the pickup system applies its effect and
// destroys it. Coins use the donut sprite; the renderer draws the others as
// shapes, from their kind.
export async function createPickup(world: World, config: PickupConfig): Promise<void> {
  const { collider, pickup, pickupTag, position, sprite } = world.stores;
  const id = world.createEntity();

  if (config.kind === "coin") {
    const coinSprite = await createSprite(
      PICKUP_VISUAL.sprite,
      PICKUP_VISUAL.frameWidth,
      PICKUP_VISUAL.frameHeight,
      1,
    );
    coinSprite.scale = PICKUP_VISUAL.scale;
    sprite[id] = coinSprite;
  }

  position[id] = {
    x: config.x,
    y:
      config.y +
      PICKUP_VISUAL.floorOffset -
      (PICKUP_VISUAL.frameHeight * PICKUP_VISUAL.scale) / 2,
  };
  collider[id] = {
    ...PICKUP_VISUAL.collider,
    layer: COLLISION_LAYER.PICKUP,
    mask: COLLISION_MASK.PICKUP,
  };
  pickup[id] = { kind: config.kind, value: config.value };
  pickupTag[id] = true;
}

export function createPlatform(
  world: World,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const { collider, position, solid } = world.stores;
  const id = world.createEntity();
  position[id] = { x, y };
  collider[id] = {
    width,
    height,
    offsetX: 0,
    offsetY: 0,
    layer: COLLISION_LAYER.PLATFORM,
    mask: COLLISION_MASK.PLATFORM,
  };
  solid[id] = true;
}

export async function createBoss(world: World, config: BossConfig): Promise<void> {
  const {
    bossTag,
    collider,
    damage,
    enemyTag,
    health,
    position,
    sprite,
  } = world.stores;
  const id = world.createEntity();
  sprite[id] = await createAnimatedSprite(
    [config.sprite],
    config.spriteWidth,
    config.spriteHeight,
    {
      idle: {
        row: 0,
        frameCount: config.frameCount,
        frameDuration: BOSS.frameDuration,
        loop: true,
      },
    },
    "idle",
  );
  position[id] = { x: config.x, y: config.y };
  enemyTag[id] = true;
  bossTag[id] = true;
  collider[id] = {
    ...COLLIDER_SIZE.BOSS,
    layer: COLLISION_LAYER.ENEMY,
    mask: COLLISION_MASK.ENEMY,
  };
  health[id] = { current: config.health, max: config.health };
  damage[id] = { amount: config.damage };
}

export async function createWalker(world: World, config: WalkerConfig): Promise<void> {
  const {
    collider,
    damage,
    enemyTag,
    flying,
    health,
    patrolAI,
    position,
    sprite,
    velocity,
  } = world.stores;
  const id = world.createEntity();

  const walkerSprite = await createAnimatedSprite(
    [
      "/assetpack/Character skin colors/Male Skin2.png",
      "/assetpack/Male Hair/Male Hair3.png",
      "/assetpack/Male Clothing/Purple Shirt v2.png",
      "/assetpack/Male Clothing/Purple Pants.png",
      "/assetpack/Male Clothing/Boots.png",
    ],
    80,
    64,
    CHARACTER_ANIMATIONS,
    "walk",
  );
  walkerSprite.scale = 1.5;
  sprite[id] = walkerSprite;

  position[id] = { x: config.x, y: config.y };
  velocity[id] = { x: 0, y: 0 };
  enemyTag[id] = true;
  collider[id] = {
    ...COLLIDER_SIZE.WALKER,
    layer: COLLISION_LAYER.ENEMY,
    mask: COLLISION_MASK.ENEMY,
  };
  health[id] = { current: config.health, max: config.health };
  damage[id] = { amount: config.damage };
  patrolAI[id] = {
    originX: config.x,
    originY: config.y,
    range: config.range,
    speed: config.speed,
    direction: config.direction,
  };
  // Without this, gravity would slow a climb, or stop a slow walker climbing.
  if (config.direction === "up" || config.direction === "down") {
    flying[id] = true;
  }
}

export async function createAssetPackPlayer(
  world: World,
  spawn: { x: number; y: number },
): Promise<void> {
  const {
    collider,
    health,
    input,
    playerTag,
    position,
    sprite,
    velocity,
  } = world.stores;
  const entityId = world.createEntity();

  const playerSprite = await createAnimatedSprite(
    [
      "/assetpack/Character skin colors/Male Skin1.png",
      "/assetpack/Male Hair/Male Hair1.png",
      "/assetpack/Male Clothing/Blue Shirt v2.png",
      "/assetpack/Male Clothing/Blue Pants.png",
    ],
    80,
    64,
    CHARACTER_ANIMATIONS,
    "idle",
  );
  playerSprite.scale = 2;
  sprite[entityId] = playerSprite;
  input[entityId] = { left: false, right: false, up: false, fire: false };
  position[entityId] = { x: spawn.x, y: spawn.y };
  velocity[entityId] = { x: 0, y: 0 };
  playerTag[entityId] = true;
  collider[entityId] = {
    ...COLLIDER_SIZE.PLAYER,
    layer: COLLISION_LAYER.PLAYER,
    mask: COLLISION_MASK.PLAYER,
  };
  health[entityId] = { ...HEALTH.PLAYER };
}

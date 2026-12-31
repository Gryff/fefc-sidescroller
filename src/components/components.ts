export type EntityId = number;

export interface AnimationDef {
  row: number;
  frameCount: number;
  frameDuration: number; // ms per frame
  loop: boolean;
}

export type AnimationMap = Record<string, AnimationDef>;

export type Sprite = Record<
  EntityId,
  {
    image: HTMLImageElement;
    width: number; // width of a single frame
    height: number; // height of a single frame
    frameCount: number; // total frames in the sheet
    currentFrame: number; // which frame to render
    animations?: AnimationMap;
    currentAnimation?: string;
    animationElapsed?: number;
    layers?: HTMLImageElement[];
    flipX?: boolean;
    scale?: number;
  }
>;

export type Position = Record<
  EntityId,
  {
    x: number;
    y: number;
  }
>;

export type Velocity = Record<
  EntityId,
  {
    x: number;
    y: number;
  }
>;

export type Input = Record<
  EntityId,
  {
    left: boolean;
    right: boolean;
    up: boolean;
    // A shot waiting for the next tick. Stays set after a quick tap.
    fire: boolean;
  }
>;

export type Projectile = Record<
  EntityId,
  {
    active: boolean;
    damage: number; // health taken by a hit, set when the shot is fired
  }
>;

export type PlayerTag = Record<EntityId, true>;
export type EnemyTag = Record<EntityId, true>;
export type BossTag = Record<EntityId, true>;
export type ObstacleTag = Record<EntityId, true>;
export type PickupTag = Record<EntityId, true>;

// Effects that last for a time.
export type PowerUpKind = "speed" | "damage";
export type PickupKind = "coin" | "health" | PowerUpKind;

export type Pickup = Record<
  EntityId,
  {
    kind: PickupKind;
    /**
     * Coins add this to the score; health restores this many points; speed and
     * damage last this many seconds.
     */
    value: number;
  }
>;

// The active power-ups. Times are in milliseconds.
export type PowerUps = Record<
  EntityId,
  Partial<Record<PowerUpKind, { remaining: number; duration: number }>>
>;
export type Solid = Record<EntityId, true>;
export type Grounded = Record<EntityId, true>;
// Time since the entity last stood on something, in milliseconds. Present only
// while it is off the ground. Only the player is tracked, for the landing sound.
export type Airborne = Record<EntityId, { ms: number }>;
export type Flying = Record<EntityId, true>;

export type Direction = "left" | "right" | "up" | "down";

export type PatrolAI = Record<
  EntityId,
  {
    originX: number;
    originY: number;
    range: number;
    speed: number;
    direction: Direction;
  }
>;

export type Damage = Record<
  EntityId,
  {
    amount: number;
  }
>;

export type Collider = Record<
  EntityId,
  {
    width: number;
    height: number;
    offsetX: number;
    offsetY: number;
    // How far the drawn feet reach below the box. Platforms stop the feet;
    // everything else goes by the box.
    feetBelow?: number;
    layer: number;
    mask: number;
  }
>;

export type CollisionEvents = Record<
  EntityId,
  {
    collidingWith: EntityId[];
  }
>;

export type Health = Record<EntityId, { current: number; max: number }>;

// Temporary post-hit immunity. Presence means the entity is currently immune to
// contact damage; `remaining` counts down in milliseconds and the component is
// removed when it expires. The renderer reads `remaining` to drive a blink.
export type Invulnerable = Record<EntityId, { remaining: number }>;

export async function createSprite(
  imageSrc: string,
  frameWidth: number,
  frameHeight: number,
  frameCount: number,
): Promise<Sprite[number]> {
  const image = new Image();
  image.src = imageSrc;
  await image.decode();

  return {
    image,
    width: frameWidth,
    height: frameHeight,
    frameCount,
    currentFrame: 0,
  };
}

export async function createAnimatedSprite(
  imageSrcs: string[],
  frameWidth: number,
  frameHeight: number,
  animations: AnimationMap,
  initialAnimation: string,
): Promise<Sprite[number]> {
  const images = await Promise.all(
    imageSrcs.map((src) => {
      const img = new Image();
      img.src = src;
      return img.decode().then(() => img);
    }),
  );

  const [base, ...layerImages] = images;
  const anim = animations[initialAnimation];

  return {
    image: base,
    width: frameWidth,
    height: frameHeight,
    frameCount: anim.frameCount,
    currentFrame: 0,
    animations,
    currentAnimation: initialAnimation,
    animationElapsed: 0,
    layers: layerImages.length > 0 ? layerImages : undefined,
  };
}

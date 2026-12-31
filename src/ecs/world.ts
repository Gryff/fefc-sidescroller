import type {
  Airborne,
  BossTag,
  Collider,
  CollisionEvents,
  Damage,
  EnemyTag,
  EntityId,
  Flying,
  Grounded,
  Health,
  Input,
  Invulnerable,
  ObstacleTag,
  PatrolAI,
  Pickup,
  PickupTag,
  PlayerTag,
  Position,
  PowerUps,
  Projectile,
  Solid,
  Sprite,
  Velocity,
} from "../components/components";

export type ComponentStores = {
  sprite: Sprite;
  position: Position;
  velocity: Velocity;
  input: Input;
  projectile: Projectile;
  playerTag: PlayerTag;
  enemyTag: EnemyTag;
  bossTag: BossTag;
  obstacleTag: ObstacleTag;
  pickupTag: PickupTag;
  pickup: Pickup;
  powerUps: PowerUps;
  collider: Collider;
  collisionEvents: CollisionEvents;
  health: Health;
  invulnerable: Invulnerable;
  solid: Solid;
  grounded: Grounded;
  airborne: Airborne;
  flying: Flying;
  patrolAI: PatrolAI;
  damage: Damage;
};

// World y is relative to the ground: entities on the ground rest at y = 0, and
// negative is up. Only drawing knows where the ground is on the screen.

// One level and everything in it. Every start of a level builds a new one, so
// nothing may hold on to a World or its stores between ticks: read `state.world`.
export class World {
  readonly width: number;
  readonly stores: ComponentStores = {
    sprite: {},
    position: {},
    velocity: {},
    input: {},
    projectile: {},
    playerTag: {},
    enemyTag: {},
    bossTag: {},
    obstacleTag: {},
    pickupTag: {},
    pickup: {},
    powerUps: {},
    collider: {},
    collisionEvents: {},
    health: {},
    invulnerable: {},
    solid: {},
    grounded: {},
    airborne: {},
    flying: {},
    patrolAI: {},
    damage: {},
  };
  // Inactive projectiles, to be used again.
  readonly projectilePool: EntityId[] = [];
  private nextEntityId: EntityId = 0;

  constructor(width: number) {
    this.width = width;
  }

  createEntity(): EntityId {
    return this.nextEntityId++;
  }

  destroyEntity(id: EntityId): void {
    for (const store of Object.values<Record<EntityId, unknown>>(this.stores)) {
      delete store[id];
    }
  }

  // The entities that have all the given components.
  query(
    first: keyof ComponentStores,
    ...rest: (keyof ComponentStores)[]
  ): EntityId[] {
    return Object.keys(this.stores[first])
      .map(Number)
      .filter((id) => rest.every((name) => id in this.stores[name]));
  }
}

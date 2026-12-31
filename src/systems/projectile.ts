import type { Sprite } from "../components/components";
import { COLLIDER_SIZE, COLLISION_LAYER, COLLISION_MASK, POWER_UPS, PROJECTILE } from "../config";
import type { World } from "../ecs/world";

// Returns whether a projectile was spawned.
export function spawnProjectile(
  world: World,
  template: Sprite[number],
  facingRight: boolean,
): boolean {
  const { collider, flying, position, powerUps, projectile, sprite, velocity } =
    world.stores;
  const [playerEntityId] = world.query("playerTag", "position");
  if (playerEntityId === undefined || !template.image.complete) return false;

  const projEntityId = world.projectilePool.pop() ?? world.createEntity();
  sprite[projEntityId] = { ...template, currentFrame: 0 };
  position[projEntityId] = {
    x: position[playerEntityId].x,
    y: position[playerEntityId].y,
  };
  velocity[projEntityId] = {
    x: facingRight ? PROJECTILE.speed : -PROJECTILE.speed,
    y: 0,
  };
  flying[projEntityId] = true;
  projectile[projEntityId] = {
    active: true,
    damage: powerUps[playerEntityId]?.damage
      ? PROJECTILE.damage * POWER_UPS.damageMultiplier
      : PROJECTILE.damage,
  };
  collider[projEntityId] = {
    ...COLLIDER_SIZE.PROJECTILE,
    layer: COLLISION_LAYER.PROJECTILE,
    mask: COLLISION_MASK.PROJECTILE,
  };
  return true;
}

// `viewWidth` is in world units. Projectiles only fly sideways.
export function updateProjectiles(
  world: World,
  cameraX: number,
  viewWidth: number,
): void {
  const { collider, position, projectile, velocity } = world.stores;
  const margin = 200;
  for (const projId in projectile) {
    if (projectile[projId] && projectile[projId].active) {
      if (position[projId] && velocity[projId]) {
        if (
          position[projId].x < cameraX - margin ||
          position[projId].x > cameraX + viewWidth + margin
        ) {
          delete collider[Number(projId)];
          projectile[projId].active = false;
          world.projectilePool.push(Number(projId));
        }
      }
    }
  }
}

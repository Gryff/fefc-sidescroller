import type { Sprite } from "../components/components";
import { COLLIDER_SIZE, COLLISION_LAYER, COLLISION_MASK, PROJECTILE } from "../config";
import { entitiesWith } from "../ecs/query";
import {
  collider,
  createEntity,
  flying,
  position,
  projectile,
  projectilePool,
  sprite,
  velocity,
} from "../ecs/stores";

// Returns whether a projectile was spawned.
export function spawnProjectile(
  template: Sprite[number],
  facingRight: boolean,
): boolean {
  const [playerEntityId] = entitiesWith("playerTag", "position");
  if (playerEntityId === undefined || !template.image.complete) return false;

  const projEntityId = projectilePool.pop() ?? createEntity();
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
  projectile[projEntityId] = { active: true };
  collider[projEntityId] = {
    ...COLLIDER_SIZE.PROJECTILE,
    layer: COLLISION_LAYER.PROJECTILE,
    mask: COLLISION_MASK.PROJECTILE,
  };
  return true;
}

// `viewWidth` is in world units. Projectiles only fly sideways.
export function updateProjectiles(
  cameraX: number,
  viewWidth: number,
): void {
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
          projectilePool.push(Number(projId));
        }
      }
    }
  }
}

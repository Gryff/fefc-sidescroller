import {
  createAssetPackPlayer,
  createBoss,
  createPickup,
  createPlatform,
  createSpike,
  createWalker,
} from "../ecs/entities";
import { World } from "../ecs/world";
import { parseLevel } from "./level-parser";
import type { LevelData } from "./level-schema";

export async function loadLevel(path: string): Promise<LevelData> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Cannot load ${path}: HTTP ${res.status}`);
  try {
    return parseLevel(await res.json());
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Invalid level ${path}: ${reason}`, { cause: error });
  }
}

// Builds the level in a World of its own, so a failure affects nothing else.
export async function spawnLevel(data: LevelData): Promise<World> {
  const world = new World(data.world.width);

  await createAssetPackPlayer(world, data.playerSpawn);

  for (const entity of data.entities) {
    switch (entity.type) {
      case "platform":
        createPlatform(world, entity.x, entity.y, entity.width, entity.height);
        break;
      case "boss":
        await createBoss(world, entity);
        break;
      case "enemy":
        await createWalker(world, { ...entity, ...entity.patrol });
        break;
      case "obstacle":
        await createSpike(world, entity);
        break;
      case "pickup":
        await createPickup(world, { ...entity, kind: entity.subtype });
        break;
      default:
        // Fails to compile if an entity type is not handled above.
        entity satisfies never;
    }
  }
  return world;
}

import type { LevelData, LevelEntity } from "./level-schema";

// Builds LevelData field by field from untrusted JSON. Anything malformed
// throws an error naming the field, such as "entities[3].patrol.speed".
export function parseLevel(data: unknown): LevelData {
  const level = readObject(data, "");
  const world = level.object("world");
  const playerSpawn = level.object("playerSpawn");
  return {
    name: level.text("name"),
    world: { width: world.positive("width") },
    playerSpawn: { x: playerSpawn.number("x"), y: playerSpawn.number("y") },
    entities: level.objects("entities").map(parseEntity),
  };
}

function parseEntity(entity: ObjectReader): LevelEntity {
  const type = entity.oneOf("type", [
    "platform",
    "boss",
    "enemy",
    "obstacle",
    "pickup",
  ]);
  switch (type) {
    case "platform":
      return {
        type,
        x: entity.number("x"),
        y: entity.number("y"),
        width: entity.positive("width"),
        height: entity.positive("height"),
      };
    case "boss":
      return {
        type,
        sprite: entity.text("sprite"),
        x: entity.number("x"),
        y: entity.number("y"),
        health: entity.positive("health"),
        damage: entity.positive("damage"),
        spriteWidth: entity.positive("spriteWidth"),
        spriteHeight: entity.positive("spriteHeight"),
        frameCount: entity.count("frameCount"),
      };
    case "enemy": {
      const subtype = entity.oneOf("subtype", ["walker"]);
      const patrol = entity.object("patrol");
      return {
        type,
        subtype,
        x: entity.number("x"),
        y: entity.number("y"),
        health: entity.positive("health"),
        damage: entity.positive("damage"),
        patrol: {
          range: patrol.positive("range"),
          // A negative speed would never reach the end of the range.
          speed: patrol.positive("speed"),
          direction: patrol.oneOf("direction", ["left", "right", "up", "down"]),
        },
      };
    }
    case "obstacle":
      return {
        type,
        subtype: entity.oneOf("subtype", ["spikes"]),
        x: entity.number("x"),
        y: entity.number("y"),
        damage: entity.positive("damage"),
      };
    case "pickup":
      return {
        type,
        subtype: entity.oneOf("subtype", ["coin", "health", "speed", "damage"]),
        x: entity.number("x"),
        y: entity.number("y"),
        value: entity.positive("value"),
      };
  }
}

interface ObjectReader {
  number(key: string): number;
  positive(key: string): number;
  count(key: string): number;
  text(key: string): string;
  oneOf<const T extends string>(key: string, options: readonly T[]): T;
  object(key: string): ObjectReader;
  objects(key: string): ObjectReader[];
}

function readObject(value: unknown, path: string): ObjectReader {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw invalid(path || "level", "an object", value);
  }
  const fields = value as Record<string, unknown>;
  const pathTo = (key: string) => (path ? `${path}.${key}` : key);

  const numberWhere = (
    key: string,
    expected: string,
    isValid: (n: number) => boolean,
  ): number => {
    const field = fields[key];
    if (typeof field !== "number" || !isValid(field)) {
      throw invalid(pathTo(key), expected, field);
    }
    return field;
  };

  return {
    // JSON can hold Infinity, written as 1e999.
    number: (key) => numberWhere(key, "a finite number", Number.isFinite),
    positive: (key) =>
      numberWhere(
        key,
        "a finite number above 0",
        (n) => Number.isFinite(n) && n > 0,
      ),
    count: (key) =>
      numberWhere(
        key,
        "a whole number above 0",
        (n) => Number.isInteger(n) && n > 0,
      ),
    text: (key) => {
      const field = fields[key];
      if (typeof field !== "string" || field === "") {
        throw invalid(pathTo(key), "a non-empty string", field);
      }
      return field;
    },
    oneOf: (key, options) => {
      const field = fields[key];
      const match = options.find((option) => option === field);
      if (match === undefined) {
        const names = options.map((option) => `"${option}"`).join(" or ");
        throw invalid(pathTo(key), names, field);
      }
      return match;
    },
    object: (key) => readObject(fields[key], pathTo(key)),
    objects: (key) => {
      const field = fields[key];
      if (!Array.isArray(field)) throw invalid(pathTo(key), "an array", field);
      return field.map((item: unknown, i) =>
        readObject(item, `${pathTo(key)}[${i}]`),
      );
    },
  };
}

function invalid(path: string, expected: string, value: unknown): Error {
  return new Error(`${path} must be ${expected}, got ${describeValue(value)}`);
}

function describeValue(value: unknown): string {
  if (value === undefined) return "nothing";
  if (typeof value === "number") return String(value);
  if (Array.isArray(value)) return "an array";
  if (typeof value === "object" && value !== null) return "an object";
  return JSON.stringify(value);
}

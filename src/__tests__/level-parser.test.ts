/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { LEVELS } from "../config";
import { parseLevel } from "../level/level-parser";
import type { LevelData } from "../level/level-schema";

const files = import.meta.glob<unknown>("../../public/levels/*.json", {
  eager: true,
  import: "default",
});

const level: LevelData = {
  name: "Test Level",
  world: { width: 5000 },
  playerSpawn: { x: 100, y: 0 },
  entities: [
    { type: "platform", x: 500, y: -70, width: 200, height: 24 },
    {
      type: "boss",
      sprite: "/sprites/boss.png",
      x: 4000,
      y: 0,
      health: 8,
      damage: 1,
      spriteWidth: 96,
      spriteHeight: 128,
      frameCount: 2,
    },
    {
      type: "enemy",
      subtype: "walker",
      x: 1200,
      y: 0,
      health: 2,
      damage: 1,
      patrol: { range: 120, speed: 1.5, direction: "right" },
    },
    { type: "obstacle", subtype: "spikes", x: 720, y: 0, damage: 1 },
    { type: "pickup", subtype: "coin", x: 500, y: -120, value: 10 },
    { type: "pickup", subtype: "speed", x: 1500, y: 0, value: 5 },
    { type: "pickup", subtype: "damage", x: 2310, y: 0, value: 10 },
  ],
};

// A copy of `level` with the field at `path` replaced, or removed if undefined.
function withField(path: string, value: unknown): unknown {
  const copy: unknown = structuredClone(level);
  const keys = path.split(/[.[\]]+/).filter(Boolean);
  const last = keys.pop() ?? "";
  const parent = keys.reduce(
    (at, key) => at[key] as Record<string, unknown>,
    copy as Record<string, unknown>,
  );
  if (value === undefined) delete parent[last];
  else parent[last] = value;
  return copy;
}

function pathsIn(value: unknown, path = ""): string[] {
  if (typeof value !== "object" || value === null) return [path];
  const children = Object.entries(value).flatMap(([key, child]) =>
    pathsIn(
      child,
      Array.isArray(value) ? `${path}[${key}]` : path ? `${path}.${key}` : key,
    ),
  );
  return path ? [path, ...children] : children;
}

function errorFrom(data: unknown): string {
  try {
    parseLevel(data);
  } catch (error) {
    if (error instanceof Error) return error.message;
  }
  throw new Error("Expected parseLevel to throw an Error");
}

describe("parseLevel", () => {
  it("finds the level files", () => {
    expect(Object.keys(files)).not.toHaveLength(0);
  });

  it.each(Object.entries(files))("accepts %s", (_file, data) => {
    expect(parseLevel(data)).toEqual(data);
  });

  it("keeps every field of every entity type", () => {
    expect(parseLevel(level)).toEqual(level);
  });

  it.each([null, "string", []])("rejects %j as a level", (data) => {
    expect(() => parseLevel(data)).toThrow("level must be an object, got ");
  });

  // Array items cannot be missing, only wrong.
  it.each(pathsIn(level).filter((path) => !path.endsWith("]")))(
    "rejects a missing %s",
    (path) => {
      const message = errorFrom(withField(path, undefined));
      expect(message.startsWith(`${path} must be `)).toBe(true);
      expect(message.endsWith(", got nothing")).toBe(true);
    },
  );

  it.each(pathsIn(level))("rejects %s of the wrong type", (path) => {
    expect(() => parseLevel(withField(path, true))).toThrow(`${path} must be `);
  });

  it.each([
    ["world.width", 0],
    ["world.width", Infinity],
    ["playerSpawn.x", NaN],
    ["playerSpawn.y", "0"],
    ["entities[0].x", Infinity],
    ["entities[0].width", 0],
    ["entities[0].height", -24],
    ["entities[1].sprite", ""],
    ["entities[1].health", 0],
    ["entities[1].spriteWidth", 0],
    ["entities[1].spriteHeight", -1],
    ["entities[1].frameCount", 0],
    ["entities[1].frameCount", 1.5],
    ["entities[2].health", NaN],
    ["entities[2].damage", -1],
    ["entities[2].patrol.range", 0],
    ["entities[2].patrol.speed", -1.5],
    ["entities[2].patrol.direction", "sideways"],
    ["entities[3].damage", 0],
    ["entities[4].value", -10],
  ])("rejects %s set to %s", (path, value) => {
    expect(() => parseLevel(withField(path, value))).toThrow(`${path} must be `);
  });

  it.each([
    ["entities[0].type", "turret"],
    ["entities[2].subtype", "flyer"],
    ["entities[3].subtype", "firepit"],
    ["entities[4].subtype", "mushroom"],
  ])("rejects an unknown %s and quotes it", (path, value) => {
    const message = errorFrom(withField(path, value));
    expect(message.startsWith(`${path} must be `)).toBe(true);
    expect(message.endsWith(`, got "${value}"`)).toBe(true);
  });

  it("says what was expected and found", () => {
    expect(() =>
      parseLevel(withField("entities[2].patrol.speed", "fast")),
    ).toThrow(
      'entities[2].patrol.speed must be a finite number above 0, got "fast"',
    );
  });
});

describe("LEVELS", () => {
  it("lists every level file once", () => {
    const paths = Object.keys(files).map((file) => file.replace("../../public", ""));
    expect([...LEVELS].sort()).toEqual(paths.sort());
  });

  it.each(LEVELS)("%s can be won: it has one boss", (path) => {
    const { entities } = parseLevel(files[`../../public${path}`]);
    expect(entities.filter((e) => e.type === "boss")).toHaveLength(1);
  });
});

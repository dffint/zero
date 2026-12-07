// src/kernel/packs/index.ts
import coreCypher from "./core.cypher" with { type: "text" };
import dmCypher from "./dm.cypher" with { type: "text" };

export const BUILTIN_PACKS: Record<string, { name: string; description: string; cypher: string }> = {
  core: {
    name: "core",
    description: "Standard hero movement, inventory & kernel management commands",
    cypher: coreCypher,
  },
  dm: {
    name: "dm",
    description: "Dungeon Master & autonomous swarm orchestration commands",
    cypher: dmCypher,
  },
};

export function getBuiltinPackCypher(packName?: string): string {
  if (!packName) {
    return Object.values(BUILTIN_PACKS).map((p) => p.cypher).join("\n\n");
  }
  return BUILTIN_PACKS[packName]?.cypher ?? "";
}

export function listBuiltinPackNames(): string[] {
  return Object.keys(BUILTIN_PACKS);
}

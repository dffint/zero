// src/kernel/evaluator.ts
import type { MacroAst, MacroDefinition } from "./types";

export function resolveMacroPayload(
  ast: MacroDefinition | MacroAst,
  tokens: string[],
  activeHero: string
): Record<string, unknown> {
  const sortedArgs = [...(ast.args ?? [])]
    .filter((a) => a && a.name != null)
    .sort((a, b) => Number(a.pos) - Number(b.pos));

  const bound: Record<string, unknown> = {};
  sortedArgs.forEach((arg, i) => {
    if (tokens[i] !== undefined) {
      bound[arg.name] = tokens[i];
    }
  });

  if (sortedArgs.length === 0 && tokens.length > 0) {
    bound.arg = tokens[0];
    bound.rawArgs = tokens.join(" ");
  }

  switch (ast.mode) {
    case "OBSERVE":
      return { type: "OBSERVE", heroId: activeHero };
    case "COMMAND":
      return {
        type: "COMMAND",
        command: {
          type: ast.commandType,
          label: `${ast.commandType?.toLowerCase()} ${tokens.join(" ")}`.trim(),
          actorId: activeHero,
          targetId: String(bound.targetId ?? ""),
          payload: bound,
        },
      };
    case "LOAD_LEVEL":
      return {
        type: "LOAD_LEVEL",
        seed: String(bound.seed ?? `seed-${Date.now()}`),
        rooms: bound.rooms ? Number(bound.rooms) : 8,
      };
    case "SYSTEM":
      return {
        type: "SYSTEM",
        systemAction: ast.systemAction,
        params: bound,
      };
    case "CYPHER":
    default:
      return {
        type: "CYPHER",
        cypher: ast.cypher ?? "",
        params: { heroId: activeHero, ...bound },
      };
  }
}

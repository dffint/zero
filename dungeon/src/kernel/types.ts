// src/kernel/types.ts

export type MacroMode = "COMMAND" | "OBSERVE" | "CYPHER" | "LOAD_LEVEL" | "SYSTEM";

export interface MacroArgDefinition {
  pos: number;
  name: string;
  kind?: string;
}

export interface MacroDefinition {
  verb: string;
  usage: string;
  description: string;
  mode: MacroMode;
  commandType?: string | null;
  systemAction?: string | null;
  cypher?: string | null;
  args: MacroArgDefinition[];
  packName?: string;
}

export interface KernelPack {
  name: string;
  description: string;
  macros: MacroDefinition[];
}

export interface KernelExecutionContext {
  actorId: string;
  role?: "hero" | "dm";
  onLoadLevel?: (seed: string, rooms: number) => Promise<void>;
  onSolveSwarm?: (action?: string) => Promise<string | void>;
  onSetStepDelay?: (delayArg?: string) => Promise<string> | string;
}

export interface KernelExecutionResult {
  ok: boolean;
  type: string;
  output?: string;
  data?: unknown;
  error?: string;
}

// Backwards-compatible aliases
export type MacroArgAst = MacroArgDefinition;
export type MacroAst = Omit<MacroDefinition, "verb" | "usage" | "description"> & {
  verb?: string;
  usage?: string;
  description?: string;
};

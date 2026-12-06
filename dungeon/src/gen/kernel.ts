// src/gen/kernel.ts
// Backwards compatibility layer re-exporting from src/kernel/
import { getBuiltinPackCypher } from "../kernel/packs";

export * from "../kernel";

export function kernelToCypher(pack?: string): string {
  return getBuiltinPackCypher(pack);
}

#!/usr/bin/env bun
// scripts/build-dungeon.ts: Singular alias for build-dungeons.ts
import { buildCampaignManifest } from "./build-dungeons";
export * from "./build-dungeons";

if (import.meta.main) {
  const compileRl = Bun.argv.includes("--rl");
  const manifestPath = await buildCampaignManifest("./public/dungeons", compileRl);
  console.log(`Generated campaign levels and manifest at ${manifestPath}`);
}

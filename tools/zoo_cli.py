#!/usr/bin/env python3
"""
tools/zoo_cli.py

Zoo Escape Relate-Native CLI.
Supports inspecting persistent Relate stores (.rl), verifying declarative Cypher levels (.cypher),
and compiling campaign levels into canonical data/zoo-escape.rl.
"""

import argparse
import json
import re
import sys
from pathlib import Path

from solver import solve_level, solve_cypher, solve_relate_db, generate_cypher_seed
from build_db import build_persistent_database

try:
    import relate
except ImportError:
    relate = None

try:
    from generator import generate_verified_level
except Exception:
    generate_verified_level = None


def cmd_verify(args: argparse.Namespace) -> int:
    path = Path(args.file)
    if not path.exists():
        print(f"Error: File not found -> {path}", file=sys.stderr)
        return 1

    suffix = path.suffix.lower()

    if suffix == ".cypher":
        cypher_text = path.read_text(encoding="utf-8")
        print(f"🔍 Verifying Cypher level '{path.name}' via embedded Relate engine...")
        result = solve_cypher(cypher_text)
        title = result.get("level_meta", {}).get("title", path.stem)
    elif suffix == ".rl":
        level_id = getattr(args, "level", None)
        target_desc = f"Level {level_id}" if level_id else "All Nodes"
        print(f"🔍 Verifying persistent Relate store '{path}' ({target_desc})...")
        result = solve_relate_db(path, level_id=level_id)
        title = result.get("level_meta", {}).get("title", f"Relate Store ({target_desc})")
    elif suffix == ".json":
        level_data = json.loads(path.read_text(encoding="utf-8"))
        title = level_data.get("title", path.name)
        print(f"🔍 Verifying JSON level '{title}' ({path})...")
        result = solve_level(level_data)
    else:
        print(f"Error: Unsupported file format '{suffix}'. Expected .cypher, .rl, or .json", file=sys.stderr)
        return 1

    if not result["solvable"]:
        print(f"❌ UNSOLVABLE: {result['reason']}")
        print(f"   States explored: {result.get('states_explored', 0)}")
        return 2

    par = result["par_moves"]
    print(f"✅ SOLVABLE in {par} moves! (Explored {result['states_explored']} states)")
    print("\nOptimal 3-Star Solution Path:")
    for idx, step in enumerate(result["solution_steps"], start=1):
        print(f"  {idx:02d}. {step}")

    if args.update_par and suffix == ".json":
        level_data["parMoves"] = par
        level_data["solutionSteps"] = result["solution_steps"]
        level_data["subtitle"] = f"Level {level_data.get('id', '?')} · Verified Par {par} moves"
        if getattr(args, "build_cypher", False) or not level_data.get("cypherSeed"):
            nodes = level_data.get("nodes", [])
            edges = level_data.get("edges", [])
            level_data["cypherSeed"] = generate_cypher_seed(nodes, edges)
            print("  Cypher seed synchronized.")
        path.write_text(json.dumps(level_data, indent=2), encoding="utf-8")
        print(f"\n💾 Updated parMoves={par} and solution in {path}")
    elif args.update_par and suffix == ".cypher":
        text = path.read_text(encoding="utf-8")
        # Update parMoves in Cypher property and header
        text = re.sub(r"parMoves:\s*\d+", f"parMoves: {par}", text)
        text = re.sub(r"Par:\s*\d+\s*moves", f"Par: {par} moves", text)
        path.write_text(text, encoding="utf-8")
        print(f"\n💾 Updated parMoves={par} in {path}")

    return 0


def cmd_inspect(args: argparse.Namespace) -> int:
    path = Path(args.file)
    if not path.exists():
        print(f"Error: File not found -> {path}", file=sys.stderr)
        return 1

    if relate is None:
        print("Error: 'relate-db' is required for database inspection.", file=sys.stderr)
        return 1

    conn = relate.connect(str(path))
    try:
        levels = conn.execute(
            "MATCH (l:Level) RETURN l.id AS id, l.title AS title, l.parMoves AS par ORDER BY l.id"
        ).fetchall()

        node_count = conn.execute("MATCH (n) RETURN count(n) AS c").fetchone()["c"]
        rel_count = conn.execute("MATCH ()-[r]->() RETURN count(r) AS c").fetchone()["c"]

        print(f"🗄️ Relate Persistent Store: {path}")
        print(f"   Total Nodes: {node_count} | Total Relationships: {rel_count}")
        print("\n" + "=" * 65)
        print(f"{'ID':<4} | {'PAR':<4} | {'LEVEL TITLE':<35} | {'ANIMALS'}")
        print("-" * 65)

        for lvl in levels:
            lid = lvl["id"]
            animals = conn.execute(
                f"MATCH (lvl:Level)<-[:IN_LEVEL]-(a:Animal) WHERE lvl.id = {lid} RETURN a.name AS name"
            ).fetchall()
            animal_names = ", ".join(a["name"] for a in animals) if animals else "N/A"
            print(f"{lid:<4} | {lvl['par']:<4} | {lvl['title']:<35} | {animal_names}")

        print("=" * 65)
        return 0
    finally:
        conn.close()


def cmd_build_db(args: argparse.Namespace) -> int:
    return build_persistent_database(levels_dir=args.levels, output_db=args.out)


def cmd_build_cypher(args: argparse.Namespace) -> int:
    path = Path(args.file)
    if not path.exists():
        print(f"Error: File not found -> {path}", file=sys.stderr)
        return 1

    level_data = json.loads(path.read_text(encoding="utf-8"))
    nodes = level_data.get("nodes", [])
    edges = level_data.get("edges", [])
    cypher = generate_cypher_seed(nodes, edges)
    level_data["cypherSeed"] = cypher
    path.write_text(json.dumps(level_data, indent=2), encoding="utf-8")
    print(f"✅ Generated and updated cypherSeed in {path}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Zoo Escape Relate-Native CLI & Verifier")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # verify
    verify_p = subparsers.add_parser("verify", help="Verify solvability of .cypher, .rl, or .json level")
    verify_p.add_argument("file", help="Path to level file (level-01.cypher, data/zoo-escape.rl, level-01.json)")
    verify_p.add_argument("--level", type=int, help="Level ID to verify when inspecting a multi-level .rl store")
    verify_p.add_argument("--update-par", action="store_true", help="Write optimal parMoves back into the file")
    verify_p.add_argument("--build-cypher", action="store_true", help="Also re-generate cypherSeed for JSON files")
    verify_p.set_defaults(func=cmd_verify)

    # inspect
    inspect_p = subparsers.add_parser("inspect", help="Inspect a persistent Relate database (.rl)")
    inspect_p.add_argument("file", nargs="?", default="data/zoo-escape.rl", help="Path to .rl database")
    inspect_p.set_defaults(func=cmd_inspect)

    # build-db
    build_p = subparsers.add_parser("build-db", help="Compile levels/*.cypher into canonical data/zoo-escape.rl")
    build_p.add_argument("--levels", default="levels", help="Directory of .cypher level files")
    build_p.add_argument("--out", default="data/zoo-escape.rl", help="Output database path")
    build_p.set_defaults(func=cmd_build_db)

    # build-cypher
    cypher_p = subparsers.add_parser("build-cypher", help="Re-generate cypherSeed for a level JSON file")
    cypher_p.add_argument("file", help="Path to level JSON file")
    cypher_p.set_defaults(func=cmd_build_cypher)

    if generate_verified_level is not None:
        def cmd_generate(args: argparse.Namespace) -> int:
            try:
                level_obj = generate_verified_level(
                    level_id=args.level_id,
                    theme=args.theme,
                    model_name=args.model,
                    max_attempts=args.retries,
                )
            except Exception as exc:
                print(f"❌ Generation failed: {exc}", file=sys.stderr)
                return 1

            out_path = Path(args.out)
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(json.dumps(level_obj, indent=2), encoding="utf-8")

            print(f"\n🎉 Saved verified level to {out_path}")
            print(f"   Title: {level_obj['title']}")
            print(f"   3-Star Par: {level_obj['parMoves']} moves")
            print("\nVerified Optimal Solution:")
            for idx, step in enumerate(level_obj.get("solutionSteps", []), start=1):
                print(f"  {idx:02d}. {step}")
            return 0

        gen_p = subparsers.add_parser("generate", help="Generate & verify a new level using LLM + LangMem + Relate")
        gen_p.add_argument("--level-id", type=int, default=3, help="Campaign level number (default: 3)")
        gen_p.add_argument("--theme", type=str, default="Arctic Aquarium & Savannah Barter", help="Puzzle theme")
        gen_p.add_argument("--model", type=str, default="openai:gpt-4o-mini", help="LangChain model identifier")
        gen_p.add_argument("--retries", type=int, default=5, help="Max self-healing LLM attempts")
        gen_p.add_argument("--out", type=str, default="levels/level-03.json", help="Output JSON file path")
        gen_p.set_defaults(func=cmd_generate)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())

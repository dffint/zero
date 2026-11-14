#!/usr/bin/env python3
import argparse
import json
import sys
from pathlib import Path
from solver import solve_level

try:
    from generator import generate_verified_level
except Exception:
    generate_verified_level = None


def cmd_verify(args: argparse.Namespace) -> int:
    path = Path(args.file)
    if not path.exists():
        print(f"Error: File not found -> {path}", file=sys.stderr)
        return 1

    level_data = json.loads(path.read_text(encoding="utf-8"))
    title = level_data.get("title", path.name)
    print(f"🔍 Verifying '{title}' ({path})...")

    result = solve_level(level_data)

    if not result["solvable"]:
        print(f"❌ UNSOLVABLE: {result['reason']}")
        print(f"   States explored: {result.get('states_explored', 0)}")
        return 2

    par = result["par_moves"]
    print(f"✅ SOLVABLE in {par} moves! (Explored {result['states_explored']} states)")
    print("\nOptimal 3-Star Solution Path:")
    for idx, step in enumerate(result["solution_steps"], start=1):
        print(f"  {idx:02d}. {step}")

    if args.update_par:
        level_data["parMoves"] = par
        level_data["subtitle"] = f"Level {level_data.get('id', '?')} · Verified Par {par} moves"
        path.write_text(json.dumps(level_data, indent=2), encoding="utf-8")
        print(f"\n💾 Updated parMoves={par} in {path}")

    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Zoo Escape Offline Level Verifier & Generator CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    verify_p = subparsers.add_parser("verify", help="Verify solvability & auto-calibrate 3-star Par")
    verify_p.add_argument("file", help="Path to exported level JSON file (e.g. level-03.json)")
    verify_p.add_argument("--update-par", action="store_true", help="Write optimal parMoves back into the JSON file")
    verify_p.set_defaults(func=cmd_verify)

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

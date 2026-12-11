"""Unified Symmetrical Command Line Interface for Zoo-Gen.

Supports:
- compile: Natural Language Prompt -> Solvable Cypher Level
- decompile: Cypher Level -> Natural Language Prompt (Macro/Spec)
- verify: Cypher Level Verification (Invariants + Relate BFS Solver + Step Trace)
- build-db: Compile Campaign Cypher Files -> Persistent Relate Database (.rl)
- inspect: Inspect Persistent Relate Database (.rl)
- mcp: Launch Stateless Model Context Protocol Server (JSON-RPC)
"""

import argparse
import glob
import json
import os
import sys
from pathlib import Path
from typing import Optional

from zoogen.core.relate_engine import create_session
from zoogen.core.invariants import check_invariants
from zoogen.core.solver import solve_cypher
from zoogen.core.diagnostics import diagnose_failure
from zoogen.core.compiler import build_persistent_database, inspect_persistent_database
from zoogen.reconstructor.cypher_to_prompt import reconstruct_prompt
from zoogen.generator.pipeline import run_pipeline


def _resolve_default_path(candidates):
    for c in candidates:
        if Path(c).exists():
            return str(c)
    return str(candidates[0])


def cmd_compile(args):
    """Compile natural language prompt to a verified solvable Cypher level."""
    prompt_text = None
    if getattr(args, "prompt", None):
        prompt_text = args.prompt.strip()
    else:
        in_path = getattr(args, "input", None) or getattr(args, "prompt_file", None)
        if not in_path:
            print("❌ Error: Must specify input prompt via -i/--input or positional prompt file.", file=sys.stderr)
            sys.exit(1)
        p = Path(in_path)
        if not p.exists():
            print(f"❌ File not found: {p}", file=sys.stderr)
            sys.exit(1)
        prompt_text = p.read_text(encoding="utf-8").strip()

    try:
        if "OLLAMA" in os.environ:
            val = os.environ["OLLAMA"]
            if not val.startswith("http://") and not val.startswith("https://"):
                val = f"http://{val}"
            os.environ["OLLAMA_HOST"] = val
        from ollama import chat
    except ImportError:
        print("❌ Error: 'ollama' package is required for live level compilation.", file=sys.stderr)
        sys.exit(1)

    def ollama_caller(messages, temperature=0.0):
        resp = chat(model=args.model, messages=messages, options={"temperature": temperature})
        return resp.message.content

    if not args.quiet:
        print(f"🔨 Compiling level using model '{args.model}'...", file=sys.stderr)

    trace_collector = [] if (getattr(args, "trace", False) or getattr(args, "trace_file", None)) else None

    try:
        cypher, res = run_pipeline(
            prompt_text,
            ollama_caller,
            max_retries=args.retries,
            level_id=args.id,
            title=args.title,
            verbose=not args.quiet,
            trace_collector=trace_collector,
        )

        out_path = getattr(args, "output", None) or getattr(args, "out", None)
        if out_path:
            p_out = Path(out_path)
            p_out.parent.mkdir(parents=True, exist_ok=True)
            p_out.write_text(cypher, encoding="utf-8")
            if not args.quiet:
                print(f"✅ Wrote verified level to {out_path}", file=sys.stderr)

        if getattr(args, "json", False):
            payload = {
                "status": "success",
                "solvable": True,
                "par_moves": res["par_moves"],
                "states_explored": res["states_explored"],
                "solution_steps": res["solution_steps"],
                "output_file": out_path,
                "cypher": cypher,
            }
            print(json.dumps(payload, indent=2))
        elif not out_path:
            print(cypher)

    except Exception as e:
        if getattr(args, "json", False):
            payload = {
                "status": "failed",
                "solvable": False,
                "error": str(e),
                "trace": trace_collector,
            }
            print(json.dumps(payload, indent=2))
        else:
            print(f"❌ Compilation failed: {e}", file=sys.stderr)
            if getattr(args, "trace", False) and trace_collector:
                print("\n=== ATTEMPT EXECUTION TRACE ===", file=sys.stderr)
                for t in trace_collector:
                    print(f"\n--- Attempt {t['attempt']} (temp={t['temperature']}) -> Status: {t['status']} ---", file=sys.stderr)
                    if "error" in t:
                        print(f"Error: {t['error']}", file=sys.stderr)
                    if "errors" in t:
                        print(f"Invariant errors: {t['errors']}", file=sys.stderr)
                    if "reason" in t:
                        print(f"Failure reason: {t['reason']}", file=sys.stderr)
                    if "diagnostic_hint" in t:
                        print(f"Diagnostic hint: {t['diagnostic_hint']}", file=sys.stderr)
                    print(f"Generated Cypher:\n{t['normalized_cypher']}", file=sys.stderr)

        if getattr(args, "trace_file", None) and trace_collector:
            Path(args.trace_file).write_text(json.dumps(trace_collector, indent=2), encoding="utf-8")
        sys.exit(1)

    if getattr(args, "trace_file", None) and trace_collector:
        Path(args.trace_file).write_text(json.dumps(trace_collector, indent=2), encoding="utf-8")


def cmd_decompile(args):
    """Decompile a Cypher level into a natural language prompt specification."""
    cypher_text = None
    if getattr(args, "cypher", None):
        cypher_text = args.cypher.strip()
    else:
        in_path = getattr(args, "input", None) or getattr(args, "file", None)
        if not in_path:
            print("❌ Error: Must specify input Cypher file via -i/--input or positional argument.", file=sys.stderr)
            sys.exit(1)
        p = Path(in_path)
        if not p.exists():
            print(f"❌ File not found: {p}", file=sys.stderr)
            sys.exit(1)
        cypher_text = p.read_text(encoding="utf-8")

    fmt = getattr(args, "format", "macro")
    prompt = reconstruct_prompt(cypher_text, format=fmt)

    out_path = getattr(args, "output", None) or getattr(args, "out", None)
    if out_path:
        p_out = Path(out_path)
        p_out.parent.mkdir(parents=True, exist_ok=True)
        p_out.write_text(prompt, encoding="utf-8")
        if not getattr(args, "json", False):
            print(f"✅ Wrote reconstructed prompt to {out_path}")

    if getattr(args, "json", False):
        payload = {
            "status": "success",
            "format": fmt,
            "output_file": out_path,
            "prompt": prompt,
        }
        print(json.dumps(payload, indent=2))
    elif not out_path:
        print(prompt)


def cmd_verify(args):
    """Verify solvability and invariants of one or more Cypher levels."""
    raw_files = getattr(args, "files", [])
    if getattr(args, "input", None):
        raw_files = [args.input]

    if not raw_files:
        print("❌ Error: No level files provided for verification.", file=sys.stderr)
        sys.exit(1)

    # Expand directories and glob patterns
    expanded_files = []
    for item in raw_files:
        if any(c in item for c in ("*", "?", "[")):
            expanded = sorted(glob.glob(item))
            expanded_files.extend(expanded)
        elif Path(item).is_dir():
            expanded_files.extend(sorted(str(p) for p in Path(item).glob("level-*.cypher")))
        else:
            expanded_files.append(item)

    if not expanded_files:
        print(f"❌ Error: No Cypher files found matching: {raw_files}", file=sys.stderr)
        sys.exit(1)

    all_results = []
    overall_exit_code = 0

    for p_str in expanded_files:
        p = Path(p_str)
        if not p.exists():
            print(f"❌ File not found: {p}", file=sys.stderr)
            overall_exit_code = 1
            continue

        cypher_text = p.read_text(encoding="utf-8")
        conn = create_session(cypher_text)
        violations = check_invariants(conn)
        conn.close()

        errors = [v for v in violations if v.severity == "error"]
        if errors:
            if getattr(args, "json", False):
                all_results.append({
                    "file": str(p),
                    "solvable": False,
                    "status": "invariant_errors",
                    "errors": [e.message for e in errors],
                })
            else:
                print(f"❌ Structural errors in {p.name}:")
                for e in errors:
                    print(f"   - {e.message}")
            overall_exit_code = max(overall_exit_code, 1)
            continue

        res = solve_cypher(cypher_text)
        if res["solvable"]:
            if getattr(args, "json", False):
                all_results.append({
                    "file": str(p),
                    "solvable": True,
                    "status": "solvable",
                    "par_moves": res["par_moves"],
                    "states_explored": res["states_explored"],
                    "solution_steps": res["solution_steps"],
                })
            else:
                print(f"✅ {p.name}: Solvable in {res['par_moves']} moves (explored {res['states_explored']} states)")
                show_steps = (args.steps is True) or (args.steps is None and len(expanded_files) == 1 and not getattr(args, "no_steps", False))
                if show_steps and res.get("solution_steps"):
                    title = res.get("level_meta", {}).get("title")
                    if title:
                        print(f"   Level: {title}")
                    print("\nOptimal Solution Path:")
                    for idx, step in enumerate(res["solution_steps"], start=1):
                        print(f"  {idx:02d}. {step}")
                    if len(expanded_files) > 1:
                        print()
        else:
            hint = diagnose_failure(cypher_text, res["reason"])
            if getattr(args, "json", False):
                all_results.append({
                    "file": str(p),
                    "solvable": False,
                    "status": "unsolvable",
                    "reason": res["reason"],
                    "diagnostic": hint,
                })
            else:
                print(f"❌ {p.name}: Unsolvable: {res['reason']}")
                print(f"   Diagnostic: {hint}")
            overall_exit_code = max(overall_exit_code, 2)

    if getattr(args, "json", False):
        print(json.dumps(all_results if len(expanded_files) > 1 else (all_results[0] if all_results else {}), indent=2))

    if overall_exit_code != 0:
        sys.exit(overall_exit_code)


def cmd_build_db(args):
    """Compile level Cypher files into canonical persistent Relate database (.rl)."""
    default_levels = _resolve_default_path(["../zoo-web/levels", "../zoo-escape/levels", "levels"])
    default_out = _resolve_default_path(["../zoo-web/data/zoo-escape.rl", "../zoo-escape/data/zoo-escape.rl", "data/zoo-escape.rl"])

    levels_dir = getattr(args, "levels", None) or default_levels
    output_db = getattr(args, "out", None) or default_out
    verbose = not getattr(args, "json", False)

    try:
        res = build_persistent_database(levels_dir=levels_dir, output_db=output_db, verbose=verbose)
        if getattr(args, "json", False):
            print(json.dumps(res, indent=2))
    except Exception as e:
        print(f"❌ Database compilation failed: {e}", file=sys.stderr)
        sys.exit(1)


def cmd_inspect(args):
    """Inspect persistent Relate database (.rl)."""
    default_db = _resolve_default_path(["../zoo-web/data/zoo-escape.rl", "../zoo-escape/data/zoo-escape.rl", "data/zoo-escape.rl"])
    db_path = getattr(args, "file", None) or default_db

    try:
        levels = inspect_persistent_database(db_path)
        if getattr(args, "json", False):
            print(json.dumps(levels, indent=2))
            return

        print(f"🗄️ Relate Persistent Store: {db_path}")
        print(f"   Compiled Campaign Levels: {len(levels)}")
        print("\n" + "=" * 70)
        print(f"{'ID':<4} | {'PAR':<4} | {'LEVEL TITLE':<35} | {'ANIMALS'}")
        print("-" * 70)
        for lvl in levels:
            animal_str = ", ".join(lvl["animals"]) if lvl["animals"] else "N/A"
            print(f"{lvl['id']:<4} | {lvl['par']:<4} | {lvl['title']:<35} | {animal_str}")
        print("=" * 70)
    except Exception as e:
        print(f"❌ Database inspection failed: {e}", file=sys.stderr)
        sys.exit(1)


def cmd_mcp(args):
    """Launch stateless Model Context Protocol (MCP) server."""
    from zoogen.mcp_server import run_mcp_server
    run_mcp_server()


def build_parser():
    parser = argparse.ArgumentParser(
        prog="zoo-gen",
        description="Zoo-Gen: Declarative Level Compiler, Decompiler, Verifier, and Database Engine"
    )

    # Shorthand top-level flags: -i / -o
    parser.add_argument("-i", "--input", help="Shorthand input file for auto-detected compile/decompile/verify")
    parser.add_argument("-o", "--output", help="Shorthand output file for auto-detected compile/decompile")

    subparsers = parser.add_subparsers(dest="command")

    # 1. Compile
    compile_p = subparsers.add_parser("compile", aliases=["generate"], help="Compile natural language prompt to Cypher level")
    compile_p.add_argument("prompt_file", nargs="?", help="Path to input prompt file")
    compile_p.add_argument("-i", "--input", help="Path to input prompt file")
    compile_p.add_argument("-o", "--output", "--out", dest="out", help="Path to write compiled .cypher file")
    compile_p.add_argument("--prompt", help="Inline prompt string")
    compile_p.add_argument("--model", default="modeltime", help="Ollama model name (default: modeltime)")
    compile_p.add_argument("--retries", type=int, default=3, help="Max self-healing generation retries")
    compile_p.add_argument("--id", type=int, default=None, help="Target level ID for (:Level {id: N})")
    compile_p.add_argument("--title", type=str, default=None, help="Target level title override")
    compile_p.add_argument("--trace", action="store_true", help="Print full diagnostic attempt trace on error")
    compile_p.add_argument("--trace-file", help="Path to write JSON execution trace")
    compile_p.add_argument("--quiet", action="store_true", help="Suppress real-time attempt progress")
    compile_p.add_argument("--json", action="store_true", help="Output machine-readable JSON result")
    compile_p.set_defaults(func=cmd_compile)

    # 2. Decompile
    decompile_p = subparsers.add_parser("decompile", aliases=["reconstruct"], help="Decompile Cypher level to prompt specification")
    decompile_p.add_argument("file", nargs="?", help="Path to .cypher file")
    decompile_p.add_argument("-i", "--input", help="Path to .cypher file")
    decompile_p.add_argument("-o", "--output", "--out", dest="out", help="Path to write reconstructed prompt")
    decompile_p.add_argument("--cypher", help="Inline Cypher string")
    decompile_p.add_argument("--format", choices=["macro", "spec"], default="macro", help="Output format: 'macro' (default) or 'spec'")
    decompile_p.add_argument("--json", action="store_true", help="Output machine-readable JSON result")
    decompile_p.set_defaults(func=cmd_decompile)

    # 3. Verify
    verify_p = subparsers.add_parser("verify", help="Verify solvability & invariants of Cypher level(s)")
    verify_p.add_argument("files", nargs="*", help="Path to .cypher file(s)")
    verify_p.add_argument("-i", "--input", help="Single .cypher file to verify")
    verify_p.add_argument("--steps", "-s", action="store_true", default=None, help="Print optimal solution steps")
    verify_p.add_argument("--no-steps", action="store_true", help="Suppress optimal solution steps")
    verify_p.add_argument("--json", action="store_true", help="Output machine-readable JSON verification result")
    verify_p.set_defaults(func=cmd_verify)

    # 4. Build Database
    build_p = subparsers.add_parser("build-db", help="Compile levels/*.cypher into canonical Relate database (.rl)")
    build_p.add_argument("--levels", help="Directory of .cypher files (default: ../zoo-escape/levels or levels)")
    build_p.add_argument("--out", help="Output database path (default: ../zoo-escape/data/zoo-escape.rl)")
    build_p.add_argument("--json", action="store_true", help="Output machine-readable JSON build summary")
    build_p.set_defaults(func=cmd_build_db)

    # 5. Inspect
    inspect_p = subparsers.add_parser("inspect", help="Inspect persistent Relate database (.rl)")
    inspect_p.add_argument("file", nargs="?", help="Path to .rl database (default: ../zoo-escape/data/zoo-escape.rl)")
    inspect_p.add_argument("--json", action="store_true", help="Output machine-readable JSON inspection list")
    inspect_p.set_defaults(func=cmd_inspect)

    # 6. MCP
    mcp_p = subparsers.add_parser("mcp", help="Start Model Context Protocol (MCP) server for agents")
    mcp_p.set_defaults(func=cmd_mcp)

    return parser


def main():
    parser = build_parser()
    args = parser.parse_args()

    # Handle shorthand top-level -i / -o routing when no subcommand is specified
    if not args.command:
        if args.input:
            in_path = Path(args.input)
            suffix = in_path.suffix.lower()
            if suffix in [".txt", ".prompt"]:
                args.func = cmd_compile
                args.prompt_file = args.input
                args.out = args.output
                args.model = "modeltime"
                args.retries = 3
                args.id = None
                args.title = None
                args.trace = False
                args.trace_file = None
                args.quiet = False
                args.json = False
                return args.func(args)
            elif suffix == ".cypher":
                if args.output:
                    args.func = cmd_decompile
                    args.file = args.input
                    args.out = args.output
                    args.format = "macro"
                    args.cypher = None
                    args.json = False
                    return args.func(args)
                else:
                    args.func = cmd_verify
                    args.files = [args.input]
                    args.steps = None
                    args.no_steps = False
                    args.json = False
                    return args.func(args)
        parser.print_help()
        sys.exit(1)

    return args.func(args)


if __name__ == "__main__":
    main()

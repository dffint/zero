"""Stateless Model Context Protocol (MCP 2.x) Server for Zoo-Gen.

Exposes native, strongly-typed tools for AI agents to compile, decompile,
verify, build, and inspect Zoo Escape levels without shell string formatting.
"""

from typing import Any, Dict, List, Optional
import json
import os
import subprocess
import tempfile
from pathlib import Path
from mcp.server.mcpserver import MCPServer

from zoogen.core.relate_engine import create_session
from zoogen.core.invariants import check_invariants
from zoogen.core.solver import solve_cypher
from zoogen.core.diagnostics import diagnose_failure
from zoogen.core.compiler import build_persistent_database, inspect_persistent_database
from zoogen.reconstructor.cypher_to_prompt import reconstruct_prompt
from zoogen.generator.pipeline import run_pipeline

server = MCPServer(
    name="zoo-gen",
    instructions="Stateless level engineering, formal verification, and compiler suite for Zoo Escape."
)


@server.tool(
    name="zoo_verify_level",
    description="Statelessly verify the structural invariants and solvability of a declarative Cypher level. Returns par moves and optimal solution path if solvable, or diagnostic hints on failure."
)
def zoo_verify_level(cypher: str) -> Dict[str, Any]:
    """
    Args:
        cypher: The full Cypher script defining the level.
    """
    conn = create_session(cypher)
    violations = check_invariants(conn)
    conn.close()

    errors = [v for v in violations if v.severity == "error"]
    if errors:
        return {
            "solvable": False,
            "status": "invariant_errors",
            "errors": [e.message for e in errors],
            "par_moves": None,
            "solution_steps": None,
            "diagnostic": f"Structural invariant violations: {'; '.join(e.message for e in errors)}"
        }

    res = solve_cypher(cypher)
    if res["solvable"]:
        return {
            "solvable": True,
            "status": "solvable",
            "par_moves": res["par_moves"],
            "states_explored": res["states_explored"],
            "solution_steps": res["solution_steps"],
            "errors": None,
            "diagnostic": None,
        }
    else:
        hint = diagnose_failure(cypher, res["reason"])
        return {
            "solvable": False,
            "status": "unsolvable",
            "reason": res["reason"],
            "par_moves": None,
            "solution_steps": None,
            "errors": None,
            "diagnostic": hint,
        }


@server.tool(
    name="zoo_compile_level",
    description="Statelessly compile a natural language level prompt into a verified, solvable declarative Cypher level using LLM and Relate solver."
)
def zoo_compile_level(
    prompt: str,
    level_id: Optional[int] = None,
    title: Optional[str] = None,
    model: str = "modeltime",
    retries: int = 3
) -> Dict[str, Any]:
    """
    Args:
        prompt: Natural language level requirements or theme description.
        level_id: Optional integer level ID.
        title: Optional title override for (:Level {title: ...}).
        model: Model name to query (default: 'modeltime').
        retries: Maximum self-healing attempts.
    """
    if "OLLAMA" in os.environ:
        val = os.environ["OLLAMA"]
        if not val.startswith("http://") and not val.startswith("https://"):
            val = f"http://{val}"
        os.environ["OLLAMA_HOST"] = val

    from ollama import chat

    def ollama_caller(messages, temperature=0.0):
        resp = chat(model=model, messages=messages, options={"temperature": temperature})
        return resp.message.content

    try:
        cypher, res = run_pipeline(
            prompt,
            ollama_caller,
            max_retries=retries,
            level_id=level_id,
            title=title,
            verbose=False,
        )
        return {
            "success": True,
            "solvable": True,
            "par_moves": res["par_moves"],
            "states_explored": res["states_explored"],
            "solution_steps": res["solution_steps"],
            "cypher": cypher,
        }
    except Exception as exc:
        return {
            "success": False,
            "solvable": False,
            "error": str(exc),
            "cypher": None,
        }


@server.tool(
    name="zoo_decompile_level",
    description="Statelessly decompile an existing Cypher level into a natural language prompt specification or macro."
)
def zoo_decompile_level(cypher: str, format: str = "macro") -> Dict[str, Any]:
    """
    Args:
        cypher: The Cypher level definition.
        format: Output format, either 'macro' (high-level requirements) or 'spec' (detailed schema).
    """
    prompt = reconstruct_prompt(cypher, format=format)
    return {
        "format": format,
        "prompt": prompt,
    }


@server.tool(
    name="zoo_build_database",
    description="Compile all Cypher level files in a directory into the consolidated persistent Relate database (.rl)."
)
def zoo_build_database(
    levels_dir: str = "../zoo-escape/levels",
    output_db: str = "../zoo-escape/data/zoo-escape.rl"
) -> Dict[str, Any]:
    """
    Args:
        levels_dir: Directory containing level-*.cypher files.
        output_db: Destination path for .rl database.
    """
    try:
        return build_persistent_database(levels_dir=levels_dir, output_db=output_db, verbose=False)
    except Exception as exc:
        return {"error": str(exc)}


@server.tool(
    name="zoo_inspect_database",
    description="Inspect a compiled persistent Relate database (.rl) and return all campaign levels and animal rosters."
)
def zoo_inspect_database(db_path: str = "../zoo-escape/data/zoo-escape.rl") -> List[Dict[str, Any]]:
    """
    Args:
        db_path: Path to the .rl database.
    """
    return inspect_persistent_database(db_path)


def _find_eval_bin() -> Optional[str]:
    candidates = [
        Path(__file__).resolve().parents[3] / "zoo-eval" / "bin" / "zoo-eval",
        Path.cwd() / "zoo-eval" / "bin" / "zoo-eval",
        Path.cwd().parent / "zoo-eval" / "bin" / "zoo-eval",
    ]
    for c in candidates:
        if c.exists() and os.access(c, os.X_OK):
            return str(c)
    return None


def _find_seed_db() -> Optional[str]:
    candidates = [
        Path(__file__).resolve().parents[3] / "zoo-web" / "data" / "zoo-seed.rl",
        Path.cwd() / "zoo-web" / "data" / "zoo-seed.rl",
        Path.cwd().parent / "zoo-web" / "data" / "zoo-seed.rl",
    ]
    for c in candidates:
        if c.exists():
            return str(c)
    return None


@server.tool(
    name="zoo_grade_level",
    description="Statelessly grade the 4D cognitive difficulty of a Cypher level using zoo-eval (branching factor, coordination depth, spatial dispersion, item dependencies). Returns difficulty score (1.0-10.0), par moves, and reachability metrics."
)
def zoo_grade_level(cypher: str) -> Dict[str, Any]:
    """
    Args:
        cypher: The full Cypher script defining the level.
    """
    eval_bin = _find_eval_bin()
    if not eval_bin:
        return {"error": "zoo-eval binary not found. Run 'bun eval:build' first."}

    with tempfile.NamedTemporaryFile("w", suffix=".cypher", delete=False) as tf:
        tf.write(cypher)
        tf_path = tf.name

    try:
        proc = subprocess.run(
            [eval_bin, "grade", "-file", tf_path, "-json"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if proc.returncode != 0:
            return {"error": f"zoo-eval grade failed: {proc.stderr}"}
        return json.loads(proc.stdout)
    finally:
        if os.path.exists(tf_path):
            os.remove(tf_path)


@server.tool(
    name="zoo_evolve_level",
    description="Procedurally evolve or synthesize a declarative Cypher level to reach an exact cognitive difficulty target score (1.0-10.0) using genetic algorithms and graph grammar motifs from zoo-seed.rl."
)
def zoo_evolve_level(
    cypher: Optional[str] = None,
    target_difficulty: float = 5.0,
    squad_size: int = 1,
    generations: int = 15,
    wants_chance: float = 0.3,
) -> Dict[str, Any]:
    """
    Args:
        cypher: Optional baseline Cypher level to upscale/evolve. If omitted, synthesizes from scratch.
        target_difficulty: Target cognitive difficulty score (1.0 - 10.0).
        squad_size: Number of animals (1-5) if generating from scratch.
        generations: Maximum genetic evolutionary generations.
        wants_chance: Probability of injecting animal craving barter chains (0.0 - 1.0).
    """
    eval_bin = _find_eval_bin()
    if not eval_bin:
        return {"error": "zoo-eval binary not found. Run 'bun eval:build' first."}

    seed_db = _find_seed_db()
    args = [
        eval_bin, "generate",
        "-target", str(target_difficulty),
        "-generations", str(generations),
        "-wants-chance", str(wants_chance),
        "-json",
    ]
    if seed_db:
        args.extend(["-seed-db", seed_db])

    tf_path = None
    if cypher and cypher.strip():
        with tempfile.NamedTemporaryFile("w", suffix=".cypher", delete=False) as tf:
            tf.write(cypher)
            tf_path = tf.name
        args.extend(["-seed-file", tf_path])
    else:
        args.extend(["-seed-squad", str(squad_size)])

    try:
        proc = subprocess.run(
            args,
            capture_output=True,
            text=True,
            timeout=30,
        )
        if proc.returncode != 0:
            return {"error": f"zoo-eval generate failed: {proc.stderr}"}
        return json.loads(proc.stdout)
    finally:
        if tf_path and os.path.exists(tf_path):
            os.remove(tf_path)


def run_mcp_server():
    """Runs the MCP server over stdio transport."""
    server.run(transport="stdio")


if __name__ == "__main__":
    run_mcp_server()

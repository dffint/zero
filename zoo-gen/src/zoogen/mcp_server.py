"""Stateless Model Context Protocol (MCP 2.x) Server for Zoo-Gen.

Exposes native, strongly-typed tools for AI agents to compile, decompile,
verify, build, and inspect Zoo Escape levels without shell string formatting.
"""

from typing import Any, Dict, List, Optional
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


def run_mcp_server():
    """Runs the MCP server over stdio transport."""
    server.run(transport="stdio")


if __name__ == "__main__":
    run_mcp_server()

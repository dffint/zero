"""Direct Cypher level generation pipeline with diagnostic feedback and solvability steering."""

import re
import sys
from typing import Any, Callable, Dict, List, Optional, Tuple
from zoogen.core.relate_engine import create_session
from zoogen.core.invariants import check_invariants
from zoogen.core.solver import solve_cypher
from zoogen.core.diagnostics import diagnose_failure
from zoogen.core.normalizer import normalize_cypher
from zoogen.generator.prompt_builder import build_messages


def clean_cypher(raw: str) -> str:
    """Strip markdown code fences and unnecessary commentary."""
    text = raw.strip()
    text = re.sub(r"^```(?:cypher)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()


def inject_level_meta(
    cypher: str,
    level_id: Optional[int] = None,
    par_moves: Optional[int] = None,
    title: Optional[str] = None,
) -> str:
    """
    Ensure the (:Level) node has the designated id, exact parMoves, and optional title.
    Replaces or updates the (lvl:Level {...}) pattern inside the Cypher script.
    """
    def _repl(match):
        alias = match.group(1) or "lvl"
        props_str = match.group(2)
        props: Dict[str, Any] = {}
        for part in re.finditer(r"(\w+)\s*:\s*('[^']*'|[^,\}]+)", props_str):
            k = part.group(1).strip()
            v = part.group(2).strip()
            props[k] = v

        if level_id is not None:
            props["id"] = str(level_id)
        if par_moves is not None:
            props["parMoves"] = str(par_moves)
        if title is not None:
            esc = title.replace("'", "\\'")
            props["title"] = f"'{esc}'"
        elif "title" not in props:
            lvl_num = level_id if level_id is not None else 1
            props["title"] = f"'Custom Level {lvl_num}'"

        formatted = ", ".join(f"{k}: {v}" for k, v in props.items())
        return f"({alias}:Level {{{formatted}}})"

    # Match (alias:Level {props})
    pattern = r"\((\w*):\s*Level\s*\{([^}]*)\}\)"
    if re.search(pattern, cypher):
        return re.sub(pattern, _repl, cypher, count=1)

    # If no Level node found, insert one at beginning of CREATE
    if "CREATE" in cypher:
        lvl_num = level_id if level_id is not None else 1
        par = par_moves if par_moves is not None else -1
        t = title if title is not None else f"Custom Level {lvl_num}"
        lvl_node = f"  (lvl:Level {{id: {lvl_num}, title: '{t}', parMoves: {par}}}),\n"
        return cypher.replace("CREATE\n", f"CREATE\n{lvl_node}", 1)

    return cypher


def run_pipeline(
    scenario_description: str,
    llm_caller: Callable[..., str],
    max_retries: int = 3,
    level_id: Optional[int] = None,
    title: Optional[str] = None,
    verbose: bool = True,
    trace_collector: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[str, Dict[str, Any]]:
    """
    Run the generation pipeline:
    1. Prompt LLM with few-shot context.
    2. Test in RelateDB memory for syntax.
    3. Run invariant checks.
    4. Run BFS solver.
    5. If failed, formulate diagnostic feedback and retry with stepped temperature.
    6. Inject exact level_id, parMoves, and title into final Cypher.
    """
    messages = build_messages(scenario_description)

    for attempt in range(1, max_retries + 1):
        temp = min(0.6, (attempt - 1) * 0.2)
        if verbose:
            print(f"[Attempt {attempt}/{max_retries}] Querying model (temperature={temp:.1f})...", file=sys.stderr)

        try:
            raw_cypher = llm_caller(messages, temp)
        except TypeError:
            raw_cypher = llm_caller(messages)

        cypher = normalize_cypher(clean_cypher(raw_cypher))

        attempt_trace: Dict[str, Any] = {
            "attempt": attempt,
            "temperature": temp,
            "raw_cypher": raw_cypher,
            "normalized_cypher": cypher,
        }

        # Step A: Syntax check via RelateDB in-memory execution
        try:
            conn = create_session(cypher)
        except Exception as e:
            if verbose:
                print(f"  ❌ Syntax error: {e}", file=sys.stderr)
                print("  🔄 Retrying with syntax correction...", file=sys.stderr)
            feedback = f"Cypher syntax error on execution: {e}. Output ONLY valid Relate Cypher statements."
            messages.append({"role": "assistant", "content": cypher})
            messages.append({"role": "user", "content": feedback})
            attempt_trace["status"] = "syntax_error"
            attempt_trace["error"] = str(e)
            if trace_collector is not None:
                trace_collector.append(attempt_trace)
            continue

        # Step B: Structural invariant check
        violations = check_invariants(conn)
        conn.close()
        errors = [v.message for v in violations if v.severity == "error"]
        if errors:
            if verbose:
                print(f"  ❌ Structural invariant violations ({len(errors)}):", file=sys.stderr)
                for err in errors:
                    print(f"     - {err}", file=sys.stderr)
                print("  🔄 Retrying with invariant feedback...", file=sys.stderr)
            feedback = f"Structural invariant violations:\n- " + "\n- ".join(errors) + "\nFix these issues and regenerate."
            messages.append({"role": "assistant", "content": cypher})
            messages.append({"role": "user", "content": feedback})
            attempt_trace["status"] = "invariant_violation"
            attempt_trace["errors"] = errors
            if trace_collector is not None:
                trace_collector.append(attempt_trace)
            continue

        # Step C: Gameplay solvability check via BFS
        solve_res = solve_cypher(cypher)
        if solve_res.get("solvable"):
            par_moves = solve_res["par_moves"]
            if verbose:
                print(f"  ✅ Solvable in {par_moves} moves (explored {solve_res.get('states_explored', 0)} states)!", file=sys.stderr)
            final_cypher = inject_level_meta(cypher, level_id=level_id, par_moves=par_moves, title=title)
            attempt_trace["status"] = "solved"
            attempt_trace["par_moves"] = par_moves
            attempt_trace["states_explored"] = solve_res.get("states_explored")
            if trace_collector is not None:
                trace_collector.append(attempt_trace)
            return final_cypher, solve_res

        # Step D: Unsolvable -> run diagnostic steering
        diagnostic_hint = diagnose_failure(cypher, solve_res.get("reason", "Level is deadlocked."))
        if verbose:
            print(f"  ❌ Solvability check failed: {solve_res.get('reason')}", file=sys.stderr)
            print(f"  💡 Diagnostic hint: {diagnostic_hint}", file=sys.stderr)
            print("  🔄 Retrying with steered feedback...", file=sys.stderr)

        feedback = (
            f"The level was structurally valid, but the solver proved it is UNSOLVABLE:\n"
            f"Reason: {solve_res.get('reason')}\n"
            f"Diagnostic hint: {diagnostic_hint}\n"
            f"Please adjust passages, keys, container locks, or animal traits so all animals can escape."
        )
        messages.append({"role": "assistant", "content": cypher})
        messages.append({"role": "user", "content": feedback})
        attempt_trace["status"] = "unsolvable"
        attempt_trace["reason"] = solve_res.get("reason")
        attempt_trace["diagnostic_hint"] = diagnostic_hint
        if trace_collector is not None:
            trace_collector.append(attempt_trace)

    raise RuntimeError(f"Failed to generate a solvable level after {max_retries} attempts.")

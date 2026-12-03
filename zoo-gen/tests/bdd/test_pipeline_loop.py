"""BDD tests for generation pipeline steering loop using mock LLM."""

import pytest
from zoogen.generator.pipeline import run_pipeline
from zoogen.generator.few_shots import FEW_SHOT_LEVEL_1_CYPHER


def test_pipeline_succeeds_on_valid_level():
    """Mock LLM returns Level 1 Cypher directly -> passes on attempt 1."""
    def mock_llm(messages):
        return FEW_SHOT_LEVEL_1_CYPHER

    cypher, res = run_pipeline("Some prompt", mock_llm, max_retries=1, level_id=8, title="Custom Title")
    assert res["solvable"]
    assert res["par_moves"] == 9
    assert "id: 8" in cypher
    assert "title: 'Custom Title'" in cypher


def test_pipeline_retries_and_recovers_after_diagnostic_feedback():
    """
    Mock LLM first returns an unsolvable level (Milo is stranded),
    then on receiving feedback, fixes the connection and returns a solvable level.
    """
    attempt_counter = 0

    unsolvable_cypher = """MATCH (n) DETACH DELETE n;
    CREATE
      (lvl:Level {id: 1, title: 'Test', parMoves: 5}),
      (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false}),
      (z1:Zone {name: 'Room1', isExit: false}),
      (z2:Zone {name: 'ExitZone', isExit: true}),
      (milo)-[:IN_ZONE]->(z1);
    """

    solvable_cypher = """MATCH (n) DETACH DELETE n;
    CREATE
      (lvl:Level {id: 1, title: 'Test', parMoves: 2}),
      (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false}),
      (z1:Zone {name: 'Room1', isExit: false}),
      (z2:Zone {name: 'ExitZone', isExit: true}),
      (milo)-[:IN_ZONE]->(z1),
      (z1)-[:CONNECTS_TO {locked: false}]->(z2);
    """

    def mock_llm(messages):
        nonlocal attempt_counter
        attempt_counter += 1
        if attempt_counter == 1:
            return unsolvable_cypher
        else:
            # Verify diagnostic hint was passed in user feedback
            last_msg = messages[-1]["content"]
            assert "Diagnostic hint:" in last_msg
            assert "Milo" in last_msg
            return solvable_cypher

    cypher, res = run_pipeline("Scenario", mock_llm, max_retries=2)
    assert attempt_counter == 2
    assert res["solvable"]
    assert res["par_moves"] == 2

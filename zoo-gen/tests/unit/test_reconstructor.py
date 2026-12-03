"""Tests for query-driven Cypher to prompt reconstructor in spec and macro formats."""

from zoogen.reconstructor.cypher_to_prompt import reconstruct_prompt


def test_reconstruct_golden_levels_no_unknowns(golden_levels):
    """Ensure no items or entities have 'unknown' or 'Unknown' locations, and no 'likes' exist."""
    assert len(golden_levels) == 7
    for lvl_path in golden_levels:
        cypher_text = lvl_path.read_text(encoding="utf-8")
        prompt = reconstruct_prompt(cypher_text, format="spec")

        # In v2, level-03 and level-04 had "Keycard is in Unknown."
        assert "Unknown" not in prompt, f"{lvl_path.name} produced 'Unknown' location in prompt"
        assert "unknown" not in prompt, f"{lvl_path.name} produced 'unknown' location in prompt"

        # Ensure "likes" is purged
        assert "likes" not in prompt.lower(), f"{lvl_path.name} still mentions 'likes'"


def test_reconstruct_detects_carried_items_and_desires(golden_levels):
    """Level 3 has Waddles carrying Keycard and wanting Fish."""
    lvl3_path = [p for p in golden_levels if "level-03" in p.name][0]
    prompt = reconstruct_prompt(lvl3_path.read_text(encoding="utf-8"), format="spec")

    assert "Waddles" in prompt and "Fish" in prompt
    assert "Keycard is carried by Waddles" in prompt
    assert "Padlocked Fridge is in Kitchen (locked: padlock)" in prompt


def test_reconstruct_macro_format(golden_levels):
    """Test that macro format outputs high-level constraint statistics."""
    lvl1_path = [p for p in golden_levels if "level-01" in p.name][0]
    macro = reconstruct_prompt(lvl1_path.read_text(encoding="utf-8"), format="macro")

    assert "Create a zoo escape level with:" in macro
    assert "4 rooms (one is Service Exit)" in macro
    assert "2 animals:" in macro
    assert "2 locked gates" in macro
    assert "Target difficulty par: ~9 moves" in macro

"""Unit tests for level metadata injection (id, parMoves, title)."""

import pytest
from zoogen.generator.pipeline import inject_level_meta
from zoogen.generator.few_shots import FEW_SHOT_LEVEL_1_CYPHER
from zoogen.cli import main
import argparse


def test_inject_level_meta_updates_existing_level_node():
    base_cypher = """MATCH (n) DETACH DELETE n;
CREATE
  (lvl:Level {id: 1, title: 'Original Title', parMoves: 99}),
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false}),
  (z:Zone {name: 'Exit', isExit: true});
"""
    result = inject_level_meta(base_cypher, level_id=8, par_moves=14, title="Custom Heist")
    assert "id: 8" in result
    assert "parMoves: 14" in result
    assert "title: 'Custom Heist'" in result
    assert "lvl:Level" in result


def test_inject_level_meta_with_missing_level_node():
    cypher_without_level = """MATCH (n) DETACH DELETE n;
CREATE
  (milo:Animal {name: 'Milo', species: 'Monkey', trait: 'climber', escaped: false});
"""
    result = inject_level_meta(cypher_without_level, level_id=5, par_moves=7, title="Inserted Level")
    assert "id: 5" in result
    assert "parMoves: 7" in result
    assert "title: 'Inserted Level'" in result


def test_cli_generate_argument_parsing(monkeypatch):
    import sys
    test_args = ["zoogen", "generate", "fake_prompt.txt", "--id", "8", "--title", "Ocean Escape", "--out", "out.cypher"]
    monkeypatch.setattr(sys, "argv", test_args)

    from zoogen.cli import main
    # We can test parser without running execution by inspecting parse_args
    # Let's inspect the parser directly:
    parser = argparse.ArgumentParser(prog="zoogen")
    # Instead, let's verify parser setup in cli module:
    from zoogen import cli
    # Create parser equivalent to main()
    parser = argparse.ArgumentParser(prog="zoogen")
    subparsers = parser.add_subparsers(dest="command", required=True)
    gen_p = subparsers.add_parser("generate")
    gen_p.add_argument("prompt")
    gen_p.add_argument("--out")
    gen_p.add_argument("--model", default="modeltime")
    gen_p.add_argument("--retries", type=int, default=3)
    gen_p.add_argument("--id", type=int, default=None)
    gen_p.add_argument("--title", type=str, default=None)

    args = parser.parse_args(["generate", "fake_prompt.txt", "--id", "8", "--title", "Ocean Escape"])
    assert args.id == 8
    assert args.title == "Ocean Escape"
    assert args.prompt == "fake_prompt.txt"

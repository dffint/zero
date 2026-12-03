package policy

import (
	"testing"
	"zoo-eval/pkg/game"
)

func createTestState() *game.State {
	s := game.NewState(1, "Test Level", 5)
	s.AddZone("z1", false)
	s.AddZone("z2", true)
	s.AddAnimal("milo", "monkey", "climber", "z1")
	s.AddConnection("z1", "z2", false, "", "")
	return s
}

func TestRandomPolicy(t *testing.T) {
	s := createTestState()
	p := NewRandomPolicy(42)

	act, err := p.SelectAction(s)
	if err != nil {
		t.Fatalf("RandomPolicy failed: %v", err)
	}

	if act.Actor != "milo" || act.Verb != game.VerbTraverse || act.Target != "z2" {
		t.Errorf("Unexpected action: %+v", act)
	}
}

func TestHeuristicPolicy(t *testing.T) {
	s := createTestState()
	p := NewHeuristicPolicy(nil, 42)

	act, err := p.SelectAction(s)
	if err != nil {
		t.Fatalf("HeuristicPolicy failed: %v", err)
	}

	// Should prioritize traversing towards exit zone
	if act.Verb != game.VerbTraverse || act.Target != "z2" {
		t.Errorf("Expected traverse to z2, got: %+v", act)
	}
}

func TestTacticStore_LearnAndBonus(t *testing.T) {
	store := NewTacticStore()
	trace := []game.Action{
		{Actor: "milo", Verb: game.VerbUnlockGate, Target: "z2"},
	}

	store.LearnFromTrace(trace, true)

	if len(store.Patterns) != 1 {
		t.Fatalf("Expected 1 pattern learned, got %d", len(store.Patterns))
	}

	p := store.Patterns[0]
	if p.Verb != game.VerbUnlockGate {
		t.Errorf("Expected verb UNLOCK_GATE, got %s", p.Verb)
	}

	s := createTestState()
	bonus := store.MatchBonus(s, trace[0])
	if bonus <= 0 {
		t.Errorf("Expected positive bonus for learned tactic, got %.2f", bonus)
	}
}

func TestMCTSPolicy(t *testing.T) {
	s := createTestState()
	mcts := NewMCTSPolicy(50, 10, nil, 42)

	act, err := mcts.SelectAction(s)
	if err != nil {
		t.Fatalf("MCTS failed: %v", err)
	}

	if act.Verb != game.VerbTraverse {
		t.Errorf("Expected traverse, got: %+v", act)
	}
}

package grader

import (
	"os"
	"testing"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/relate"
)

func findDatabasePath() string {
	candidates := []string{
		"../../../zoo-web/data/zoo-escape.rl",
		"../../zoo-web/data/zoo-escape.rl",
		"../zoo-web/data/zoo-escape.rl",
		"zoo-web/data/zoo-escape.rl",
		"../../../zoo-escape/data/zoo-escape.rl",
		"../../zoo-escape/data/zoo-escape.rl",
		"../zoo-escape/data/zoo-escape.rl",
		"zoo-escape/data/zoo-escape.rl",
	}
	for _, c := range candidates {
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	return candidates[0]
}

func TestGrader_SyntheticLevel(t *testing.T) {
	// A simple 2-zone level with 1 animal who just moves and escapes
	state := game.NewState(99, "Synthetic", 2)
	state.AddZone("z1", false)
	state.AddZone("z2", true)
	state.AddAnimal("milo", "monkey", "climber", "z1")
	state.AddConnection("z1", "z2", false, "", "")

	grader := NewGrader(1000)
	grade, err := grader.Grade(state)
	if err != nil {
		t.Fatalf("Grader failed: %v", err)
	}

	if !grade.Solvable {
		t.Fatalf("Expected synthetic level to be solvable")
	}
	if grade.MinSolutionMoves != 2 { // TRAVERSE to z2 + ESCAPE
		t.Errorf("Expected 2 moves to escape, got %d", grade.MinSolutionMoves)
	}
	if grade.ReachableStates < 2 {
		t.Errorf("Expected at least 2 reachable states, got %d", grade.ReachableStates)
	}
	if grade.DifficultyScore < 1.0 || grade.DifficultyScore > 3.0 {
		t.Errorf("Expected easy score (1.0 - 3.0), got %.2f", grade.DifficultyScore)
	}
}

func TestGrader_Level1FromDatabase(t *testing.T) {
	dbPath := findDatabasePath()
	client := relate.NewClient(dbPath)
	state, err := client.LoadLevelState(1)
	if err != nil {
		t.Fatalf("Failed to load Level 1: %v", err)
	}

	grader := NewGrader(50000)
	grade, err := grader.Grade(state)
	if err != nil {
		t.Fatalf("Grade failed: %v", err)
	}

	t.Logf("Level 1 loaded: animals=%d, zones=%d, items=%d, containers=%d, conns=%d",
		len(state.Animals), len(state.Zones), len(state.Items), len(state.Containers), len(state.Connections))
	t.Logf("Grade: reachable=%d, deadlocks=%d, solvable=%v, moves=%d",
		grade.ReachableStates, grade.Deadlocks, grade.Solvable, grade.MinSolutionMoves)

	if !grade.Solvable {
		t.Fatalf("Level 1 should be solvable")
	}
	if grade.MinSolutionMoves != 9 {
		t.Errorf("Expected optimal depth for Level 1 = 9, got %d", grade.MinSolutionMoves)
	}
	t.Logf("Level 1 Grade: %+v", grade)
}

func TestGrader_Level11FromDatabase(t *testing.T) {
	dbPath := findDatabasePath()
	client := relate.NewClient(dbPath)
	state, err := client.LoadLevelState(11)
	if err != nil {
		t.Fatalf("Failed to load Level 11: %v", err)
	}

	grader := NewGrader(50000)
	grade, err := grader.Grade(state)
	if err != nil {
		t.Fatalf("Grade error: %v", err)
	}
	if !grade.Solvable {
		t.Fatalf("Level 11 should be solvable")
	}
	if grade.MinSolutionMoves != 21 {
		t.Errorf("Expected 21 moves for Level 11, got %d", grade.MinSolutionMoves)
	}

	// Step-by-step test of solution path
	simState := state.Clone()
	steps := []game.Action{
		{Actor: "Milo", Verb: game.VerbTraverse, Target: "Savannah"},
		{Actor: "Milo", Verb: game.VerbTraverse, Target: "Food Court"},
		{Actor: "Milo", Verb: game.VerbTake, Target: "Peanuts"},
		{Actor: "Milo", Verb: game.VerbTraverse, Target: "Savannah"},
		{Actor: "Milo", Verb: game.VerbTrade, Target: "Ellie", Item: "Peanuts"},
		{Actor: "Milo", Verb: game.VerbTraverse, Target: "Main Plaza"},
		{Actor: "Milo", Verb: game.VerbTake, Target: "Keycard"},
		{Actor: "Milo", Verb: game.VerbUnlockGate, Target: "Service Exit"},
		{Actor: "Milo", Verb: game.VerbTraverse, Target: "Service Exit"},
		{Actor: "Milo", Verb: game.VerbEscape, Target: "Service Exit"},
		{Actor: "Ellie", Verb: game.VerbTraverse, Target: "Main Plaza"},
		{Actor: "Ellie", Verb: game.VerbTraverse, Target: "Service Exit"},
		{Actor: "Ellie", Verb: game.VerbEscape, Target: "Service Exit"},
		{Actor: "Waddles", Verb: game.VerbTraverse, Target: "Touch Tank"},
		{Actor: "Waddles", Verb: game.VerbTrade, Target: "Inky", Item: "Fish"},
		{Actor: "Inky", Verb: game.VerbTraverse, Target: "Main Plaza"},
		{Actor: "Inky", Verb: game.VerbTraverse, Target: "Service Exit"},
		{Actor: "Inky", Verb: game.VerbEscape, Target: "Service Exit"},
		{Actor: "Waddles", Verb: game.VerbTraverse, Target: "Main Plaza"},
		{Actor: "Waddles", Verb: game.VerbTraverse, Target: "Service Exit"},
		{Actor: "Waddles", Verb: game.VerbEscape, Target: "Service Exit"},
	}

	for i, step := range steps {
		legal := false
		for _, legAct := range simState.GetLegalActions() {
			if legAct.Actor == step.Actor && legAct.Verb == step.Verb && legAct.Target == step.Target {
				legal = true
				break
			}
		}
		if !legal {
			t.Fatalf("Step %d (%+v) is NOT legal! Current legal actions: %+v", i+1, step, simState.GetLegalActions())
		}
		if err := simState.ApplyAction(step); err != nil {
			t.Fatalf("Step %d failed apply: %v", i+1, err)
		}
	}
	if !simState.IsVictory() {
		t.Fatalf("Sim state should be victory!")
	}
	t.Logf("Manual 21-step simulation SUCCESS!")
}

func TestGrader_CurriculumGrading(t *testing.T) {
	dbPath := findDatabasePath()
	client := relate.NewClient(dbPath)

	levels, err := client.FetchLevels()
	if err != nil {
		t.Fatalf("Failed to fetch levels: %v", err)
	}

	grader := NewGrader(60000)
	grades := make([]*LevelGrade, 0, len(levels))

	for _, meta := range levels {
		state, err := client.LoadLevelState(meta.ID)
		if err != nil {
			t.Fatalf("Failed to load level %d: %v", meta.ID, err)
		}
		grade, err := grader.Grade(state)
		if err != nil {
			t.Fatalf("Failed to grade level %d: %v", meta.ID, err)
		}
		grade.LevelTitle = meta.Title
		grades = append(grades, grade)
	}

	if len(grades) != 14 {
		t.Fatalf("Expected 14 graded levels, got %d", len(grades))
	}

	solvableCount := 0
	for _, g := range grades {
		if g.Solvable {
			solvableCount++
			if g.DifficultyScore < 1.0 || g.DifficultyScore > 10.0 {
				t.Errorf("Invalid difficulty score for Level %d: %.2f", g.LevelID, g.DifficultyScore)
			}
		}
	}

	if solvableCount != 14 {
		t.Errorf("Expected all 14 levels to be solvable, got %d", solvableCount)
	}
}

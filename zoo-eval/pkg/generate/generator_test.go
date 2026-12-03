package generate

import (
	"math"
	"testing"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/grader"
)

func createSeedLevel() *game.State {
	s := game.NewState(101, "Seed Enclosure", 5)
	s.AddZone("Start", false)
	s.AddZone("Exit", true)
	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddConnection("Start", "Exit", false, "", "")
	return s
}

func TestGenerator_Mutations(t *testing.T) {
	seed := createSeedLevel()
	mutator := NewMutator(42)

	mutated, err := mutator.Mutate(seed)
	if err != nil {
		t.Fatalf("Mutation failed: %v", err)
	}

	if mutated == nil {
		t.Fatalf("Mutated state should not be nil")
	}
}

func TestGenerator_GenerateTargetDifficulty(t *testing.T) {
	seed := createSeedLevel()
	gr := grader.NewGrader(10000)

	// Target a slightly harder difficulty than the trivial seed (seed score is ~1.2)
	target := 3.5
	gen := NewGenerator(gr, 42)

	result, err := gen.Generate(seed, target, 10, 5)
	if err != nil {
		t.Fatalf("Generation failed: %v", err)
	}

	if !result.Grade.Solvable {
		t.Fatalf("Generated level must be solvable")
	}

	diff := math.Abs(result.Grade.DifficultyScore - target)
	t.Logf("Seed Score: ~1.2 -> Generated Score: %.2f (Target: %.2f, Delta: %.2f)",
		result.Grade.DifficultyScore, target, diff)

	if diff > 1.5 {
		t.Errorf("Generated difficulty score %.2f too far from target %.2f",
			result.Grade.DifficultyScore, target)
	}

	cypher := result.ToCypher()
	if len(cypher) == 0 {
		t.Errorf("Expected non-empty Cypher export for generated level")
	}
}

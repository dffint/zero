package generate

import (
	"math"
	"strings"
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

func TestGenerator_SquadSeed(t *testing.T) {
	for squadSize := 1; squadSize <= 4; squadSize++ {
		seed := CreateSquadSeed(100+squadSize, squadSize)
		if len(seed.Animals) != squadSize {
			t.Errorf("Expected %d animals for squadSize %d, got %d", squadSize, squadSize, len(seed.Animals))
		}
		if len(seed.Zones) < squadSize+2 {
			t.Errorf("Expected at least %d zones for squadSize %d, got %d", squadSize+2, squadSize, len(seed.Zones))
		}

		gr := grader.NewGrader(15000)
		grade, err := gr.Grade(seed)
		if err != nil {
			t.Fatalf("Failed to grade squad %d seed: %v", squadSize, err)
		}
		if !grade.Solvable {
			t.Errorf("Squad %d seed must be solvable initially (reachable: %d, maxStates: %d, deadlocks: %d)", squadSize, grade.ReachableStates, gr.MaxStates, grade.Deadlocks)
		}
	}
}

func TestGenerator_Mutations(t *testing.T) {
	seed := createSeedLevel()
	mutator := NewMutator(42, 0.3)

	mutated, err := mutator.Mutate(seed)
	if err != nil {
		t.Fatalf("Mutation failed: %v", err)
	}

	if mutated == nil {
		t.Fatalf("Mutated state should not be nil")
	}
}

func TestGenerator_MultiAnimalGenerationWithBarter(t *testing.T) {
	seed := CreateSquadSeed(200, 2) // Milo (climber) + Inky (aquatic)
	gr := grader.NewGrader(15000)

	target := 5.0
	gen := NewGenerator(gr, 42, 0.5) // 50% chance of barter mutations

	result, err := gen.Generate(seed, target, 12, 6)
	if err != nil {
		t.Fatalf("Generation failed: %v", err)
	}

	if !result.Grade.Solvable {
		t.Fatalf("Generated 2-animal level must be solvable")
	}

	t.Logf("Multi-Animal Level (Score: %.2f, Target: %.2f, Moves: %d, States: %d, Chokepoints: %d)",
		result.Grade.DifficultyScore, target, result.Grade.MinSolutionMoves,
		result.Grade.ReachableStates, result.Grade.Chokepoints)

	cypher := result.ToCypher()
	if len(cypher) == 0 {
		t.Errorf("Expected non-empty Cypher export for generated level")
	}
}

func TestGenerator_GenerateTargetDifficulty(t *testing.T) {
	seed := createSeedLevel()
	gr := grader.NewGrader(10000)

	// Target a slightly harder difficulty than the trivial seed (seed score is ~1.2)
	target := 3.5
	gen := NewGenerator(gr, 42, 0.0)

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

func TestValidator_InvariantsAndRepair(t *testing.T) {
	s := game.NewState(301, "Test Invariant Level", 5)
	s.AddZone("Start", false)
	s.AddZone("Exit", true)
	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddConnection("Start", "Exit", true, "exit_lock", "")

	// 1. Add orphan key
	s.AddItem("Ghost Key", "non_existent_lock", "Start")

	// 2. Add empty container
	s.AddContainer("Empty Safe", "padlock", "Start", true)

	violations := ValidateInvariants(s)
	if len(violations) < 2 {
		t.Fatalf("Expected at least 2 violations (orphan key, empty container), got %d: %v", len(violations), violations)
	}

	// Repair invariants
	RepairInvariants(s)

	postViolations := ValidateInvariants(s)
	if len(postViolations) != 0 {
		t.Errorf("Expected 0 violations after repair, got %d: %v", len(postViolations), postViolations)
	}

	// Verify container is not empty
	cont := s.Containers["Empty Safe"]
	if len(cont.Carries) == 0 {
		t.Errorf("Container should not be empty after repair")
	}
}

func TestValidator_KeyAccessibility(t *testing.T) {
	s := game.NewState(302, "Inaccessible Key Level", 5)
	s.AddZone("Start", false)
	s.AddZone("Chamber", false)
	s.AddZone("Exit", true)

	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddConnection("Start", "Chamber", true, "heavy_lock", "")
	s.AddConnection("Chamber", "Exit", true, "exit_lock", "")

	// Key is trapped behind the lock it unlocks, with no operative inside
	s.AddItem("heavy_lock Key", "heavy_lock", "Chamber")
	s.AddItem("exit_lock Key", "exit_lock", "Start")

	violations := ValidateInvariants(s)
	foundInaccessible := false
	for _, v := range violations {
		if strings.Contains(v, "locked inside room 'Chamber' with no animal inside with it") {
			foundInaccessible = true
			break
		}
	}
	if !foundInaccessible {
		t.Fatalf("Expected violation about key locked inside room without animal, got: %v", violations)
	}

	// Repair invariants
	RepairInvariants(s)

	postViolations := ValidateInvariants(s)
	if len(postViolations) != 0 {
		t.Errorf("Expected 0 violations after repair, got: %v", postViolations)
	}

	// Verify the key was moved to an accessible zone (Start)
	keyZone := GetItemZone(s, "heavy_lock Key")
	if keyZone != "Start" {
		t.Errorf("Expected key to be moved to 'Start', but got '%s'", keyZone)
	}
}

func TestValidator_KeyWithTrappedOperative(t *testing.T) {
	s := game.NewState(303, "Co-op Trapped Operative Level", 5)
	s.AddZone("Start", false)
	s.AddZone("Chamber", false)
	s.AddZone("Exit", true)

	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddAnimal("Bandit", "raccoon", "lockpick", "Chamber") // trapped inside with the key
	s.AddConnection("Start", "Chamber", true, "heavy_lock", "")
	s.AddConnection("Chamber", "Exit", true, "exit_lock", "")

	// Key is in Chamber, but Bandit is inside with it
	s.AddItem("heavy_lock Key", "heavy_lock", "Chamber")
	s.AddItem("exit_lock Key", "exit_lock", "Start")

	violations := ValidateInvariants(s)
	if len(violations) != 0 {
		t.Errorf("Expected 0 violations when operative is trapped with key, got: %v", violations)
	}
}

func TestValidator_NeverProducesInaccessibleKeys(t *testing.T) {
	g := grader.NewGrader(15000)
	for seed := int64(1); seed <= 3; seed++ {
		gen := NewGenerator(g, seed, 0.75)
		baseState := CreateSquadSeed(200+int(seed), 3)

		res, err := gen.Generate(baseState, 5.0, 5, 3)
		if err != nil {
			t.Fatalf("Generation failed for seed %d: %v", seed, err)
		}

		violations := ValidateInvariants(res.State)
		if len(violations) != 0 {
			t.Errorf("Seed %d generated state with invariant violations: %v", seed, violations)
		}
	}
}

func TestValidator_SelfNestingKeyDetectionAndRepair(t *testing.T) {
	s := game.NewState(304, "Self-Nesting Key Tautology Level", 5)
	s.AddZone("Start", false)
	s.AddZone("Exit", true)
	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddConnection("Start", "Exit", false, "", "")

	// Container carrying the key that unlocks itself
	s.AddContainer("Safe_1", "safe_dial", "Start", true)
	s.AddItem("safe_dial Key", "safe_dial", "")
	s.Containers["Safe_1"].Carries = append(s.Containers["Safe_1"].Carries, "safe_dial Key")

	violations := ValidateInvariants(s)
	foundSelfNesting := false
	for _, v := range violations {
		if strings.Contains(v, "carries key 'safe_dial Key' that unlocks its own lockType") {
			foundSelfNesting = true
			break
		}
	}
	if !foundSelfNesting {
		t.Fatalf("Expected self-nesting key violation, got: %v", violations)
	}

	// Repair invariants
	RepairInvariants(s)

	postViolations := ValidateInvariants(s)
	for _, v := range postViolations {
		if strings.Contains(v, "unlocks its own lockType") {
			t.Errorf("Self-nesting violation still present after repair: %s", v)
		}
	}

	// Verify safe no longer carries the self-unlocking key
	cont := s.Containers["Safe_1"]
	for _, carried := range cont.Carries {
		if carried == "safe_dial Key" {
			t.Errorf("Safe_1 should not carry safe_dial Key after repair")
		}
	}
}

func TestValidator_CircularLockDependencyDetection(t *testing.T) {
	s := game.NewState(305, "Circular Dependency Level", 5)
	s.AddZone("Start", false)
	s.AddZone("ChamberA", false)
	s.AddZone("ChamberB", false)
	s.AddZone("Exit", true)

	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddConnection("Start", "ChamberA", true, "lock_a", "")
	s.AddConnection("ChamberA", "ChamberB", true, "lock_b", "")
	s.AddConnection("ChamberB", "Exit", false, "", "")

	// Key A is inside ChamberB (guarded by lock_b, which is guarded by lock_a)
	s.AddItem("Key A", "lock_a", "ChamberB")
	// Key B is inside ChamberA (guarded by lock_a)
	s.AddItem("Key B", "lock_b", "ChamberA")

	cycles := FindLockDependencyCycles(s)
	if len(cycles) == 0 {
		t.Fatalf("Expected cycle between lock_a and lock_b, found none")
	}

	violations := ValidateInvariants(s)
	foundCycle := false
	for _, v := range violations {
		if strings.Contains(v, "circular lock dependency cycle detected") {
			foundCycle = true
			break
		}
	}
	if !foundCycle {
		t.Fatalf("Expected violation about circular lock dependency, got: %v", violations)
	}

	// Repair invariants
	RepairInvariants(s)

	postCycles := FindLockDependencyCycles(s)
	if len(postCycles) != 0 {
		t.Errorf("Expected 0 cycles after repair, got: %v", postCycles)
	}
}

func TestValidator_RedundantKeyDetectionAndRepair(t *testing.T) {
	s := game.NewState(306, "Redundant Keys Level", 5)
	s.AddZone("Start", false)
	s.AddZone("Exit", true)
	s.AddAnimal("Milo", "monkey", "climber", "Start")
	s.AddConnection("Start", "Exit", true, "exit_gate", "")

	// Two identical keys for a single gate
	s.AddItem("Keycard 1", "exit_gate", "Start")
	s.AddItem("Keycard 2", "exit_gate", "Start")

	violations := ValidateInvariants(s)
	foundRedundant := false
	for _, v := range violations {
		if strings.Contains(v, "redundant keys detected") {
			foundRedundant = true
			break
		}
	}
	if !foundRedundant {
		t.Fatalf("Expected redundant keys violation, got: %v", violations)
	}

	RepairInvariants(s)

	postViolations := ValidateInvariants(s)
	for _, v := range postViolations {
		if strings.Contains(v, "redundant keys detected") {
			t.Errorf("Redundant keys violation still present after repair: %s", v)
		}
	}
}

func TestValidator_CravingInvariants(t *testing.T) {
	// 1. Self-craving tautology: animal carries what it craves
	s1 := game.NewState(307, "Self-Craving Level", 5)
	s1.AddZone("Start", false)
	s1.AddZone("Exit", true)
	s1.AddAnimal("Milo", "monkey", "climber", "Start")
	s1.AddConnection("Start", "Exit", false, "", "")
	s1.AddItem("Banana", "", "Start")
	s1.Animals["Milo"].Wants = "Banana"
	s1.Animals["Milo"].Inventory = []string{"Banana"}

	v1 := ValidateInvariants(s1)
	foundSelfCraving := false
	for _, v := range v1 {
		if strings.Contains(v, "already carries the item it craves") {
			foundSelfCraving = true
			break
		}
	}
	if !foundSelfCraving {
		t.Fatalf("Expected self-craving violation, got: %v", v1)
	}

	// 2. Universal craving paralysis: all animals have unmet cravings
	s2 := game.NewState(308, "Paralysis Level", 5)
	s2.AddZone("ZoneA", false)
	s2.AddZone("ZoneB", false)
	s2.AddZone("Exit", true)
	s2.AddAnimal("Milo", "monkey", "climber", "ZoneA")
	s2.AddAnimal("Bandit", "raccoon", "lockpick", "ZoneB")
	s2.AddConnection("ZoneA", "ZoneB", false, "", "")
	s2.AddConnection("ZoneB", "Exit", false, "", "")
	s2.AddItem("Banana", "", "ZoneA")
	s2.AddItem("Apple", "", "ZoneB")
	s2.Animals["Milo"].Wants = "Apple"
	s2.Animals["Bandit"].Wants = "Banana"

	v2 := ValidateInvariants(s2)
	foundParalysis := false
	for _, v := range v2 {
		if strings.Contains(v, "universal craving paralysis") {
			foundParalysis = true
			break
		}
	}
	if !foundParalysis {
		t.Fatalf("Expected universal craving paralysis violation, got: %v", v2)
	}
}

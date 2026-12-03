package game

import (
	"testing"
)

func createTestLevel1() *State {
	s := NewState(1, "Level 1: The Touch Tank Heist", 9)
	s.AddZone("Primate Enclosure", false)
	s.AddZone("Touch Tank", false)
	s.AddZone("Main Plaza", false)
	s.AddZone("Service Exit", true)

	s.AddAnimal("Milo", "Monkey", "climber", "Primate Enclosure")
	s.AddAnimal("Inky", "Octopus", "aquatic", "Touch Tank")

	s.AddItem("Keycard", "security_gate", "Main Plaza")

	// Connections (bidirectional where appropriate)
	s.AddConnection("Touch Tank", "Main Plaza", false, "", "aquatic")
	s.AddConnection("Main Plaza", "Touch Tank", false, "", "aquatic")

	s.AddConnection("Primate Enclosure", "Main Plaza", true, "security_gate", "")
	s.AddConnection("Main Plaza", "Primate Enclosure", true, "security_gate", "")

	s.AddConnection("Main Plaza", "Service Exit", true, "security_gate", "")
	s.AddConnection("Service Exit", "Main Plaza", true, "security_gate", "")

	return s
}

func TestGameState_LegalActions(t *testing.T) {
	s := createTestLevel1()
	actions := s.GetLegalActions()

	// Inky in Touch Tank has aquatic trait and connects to Main Plaza (unlocked)
	foundInkyMove := false
	for _, a := range actions {
		if a.Actor == "Inky" && a.Verb == VerbTraverse && a.Target == "Main Plaza" {
			foundInkyMove = true
		}
	}
	if !foundInkyMove {
		t.Errorf("Expected legal action for Inky to traverse to Main Plaza")
	}

	// Milo in Primate Enclosure cannot traverse to Main Plaza because corridor is locked
	for _, a := range actions {
		if a.Actor == "Milo" && a.Verb == VerbTraverse && a.Target == "Main Plaza" {
			t.Errorf("Milo should not be able to traverse locked gate to Main Plaza")
		}
	}
}

func TestGameState_StepAndWin(t *testing.T) {
	s := createTestLevel1()

	// 1. Inky moves to Main Plaza
	act1 := Action{Actor: "Inky", Verb: VerbTraverse, Target: "Main Plaza"}
	err := s.ApplyAction(act1)
	if err != nil {
		t.Fatalf("Failed step 1: %v", err)
	}

	// 2. Inky takes Keycard
	act2 := Action{Actor: "Inky", Verb: VerbTake, Target: "Keycard"}
	err = s.ApplyAction(act2)
	if err != nil {
		t.Fatalf("Failed step 2: %v", err)
	}
	if !s.IsCarrying("Inky", "Keycard") {
		t.Errorf("Inky should be carrying Keycard")
	}

	// 3. Inky unlocks Primate Enclosure
	act3 := Action{Actor: "Inky", Verb: VerbUnlockGate, Target: "Primate Enclosure"}
	err = s.ApplyAction(act3)
	if err != nil {
		t.Fatalf("Failed step 3: %v", err)
	}

	// 4. Milo traverses Primate Enclosure -> Main Plaza
	act4 := Action{Actor: "Milo", Verb: VerbTraverse, Target: "Main Plaza"}
	err = s.ApplyAction(act4)
	if err != nil {
		t.Fatalf("Failed step 4: %v", err)
	}

	// 5. Inky unlocks Service Exit
	act5 := Action{Actor: "Inky", Verb: VerbUnlockGate, Target: "Service Exit"}
	err = s.ApplyAction(act5)
	if err != nil {
		t.Fatalf("Failed step 5: %v", err)
	}

	// 6. Milo traverses to Service Exit
	act6 := Action{Actor: "Milo", Verb: VerbTraverse, Target: "Service Exit"}
	err = s.ApplyAction(act6)
	if err != nil {
		t.Fatalf("Failed step 6: %v", err)
	}

	// 7. Milo escapes
	act7 := Action{Actor: "Milo", Verb: VerbEscape, Target: "Service Exit"}
	err = s.ApplyAction(act7)
	if err != nil {
		t.Fatalf("Failed step 7: %v", err)
	}
	if !s.Animals["Milo"].Escaped {
		t.Errorf("Milo should be escaped")
	}

	// 8. Inky traverses to Service Exit
	act8 := Action{Actor: "Inky", Verb: VerbTraverse, Target: "Service Exit"}
	err = s.ApplyAction(act8)
	if err != nil {
		t.Fatalf("Failed step 8: %v", err)
	}

	// 9. Inky escapes
	act9 := Action{Actor: "Inky", Verb: VerbEscape, Target: "Service Exit"}
	err = s.ApplyAction(act9)
	if err != nil {
		t.Fatalf("Failed step 9: %v", err)
	}

	if !s.IsVictory() {
		t.Errorf("Squad should have achieved victory!")
	}
	if s.MoveCount != 9 {
		t.Errorf("Expected 9 moves, got %d", s.MoveCount)
	}
}

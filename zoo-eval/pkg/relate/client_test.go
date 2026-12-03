package relate

import (
	"os"
	"testing"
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

func TestRelateClient_QueryLevels(t *testing.T) {
	dbPath := findDatabasePath()

	client := NewClient(dbPath)
	levels, err := client.FetchLevels()
	if err != nil {
		t.Fatalf("Failed to fetch levels: %v", err)
	}

	if len(levels) != 14 {
		t.Fatalf("Expected 14 levels in database, got %d", len(levels))
	}

	lvl1 := levels[0]
	if lvl1.ID != 1 {
		t.Errorf("Expected Level 1 ID=1, got %d", lvl1.ID)
	}
	if lvl1.ParMoves != 9 {
		t.Errorf("Expected Level 1 Par=9, got %d", lvl1.ParMoves)
	}
}

func TestRelateClient_LoadLevelDetails(t *testing.T) {
	dbPath := findDatabasePath()

	client := NewClient(dbPath)
	state, err := client.LoadLevelState(1)
	if err != nil {
		t.Fatalf("Failed to load level 1 state: %v", err)
	}

	if state.LevelID != 1 {
		t.Errorf("Expected state LevelID=1, got %d", state.LevelID)
	}
	if len(state.Animals) != 2 {
		t.Errorf("Expected 2 animals in Level 1 (Milo, Inky), got %d", len(state.Animals))
	}
	if len(state.Zones) != 4 {
		t.Errorf("Expected 4 zones in Level 1, got %d", len(state.Zones))
	}
}

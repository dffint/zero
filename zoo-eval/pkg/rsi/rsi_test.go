package rsi

import (
	"os"
	"testing"
	"zoo-eval/pkg/grader"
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

func TestRSI_CurriculumSplit(t *testing.T) {
	dbPath := findDatabasePath()
	client := relate.NewClient(dbPath)
	gr := grader.NewGrader(25000)

	engine := NewRSIEngine(client, gr, 50)
	splits, err := engine.ComputeSplits()
	if err != nil {
		t.Fatalf("Failed to compute splits: %v", err)
	}

	if len(splits.Train) == 0 {
		t.Errorf("Expected non-empty Train split")
	}
	if len(splits.Validation) == 0 {
		t.Errorf("Expected non-empty Validation split")
	}
	if len(splits.Holdout) == 0 {
		t.Errorf("Expected non-empty Holdout split")
	}

	t.Logf("Curriculum Splits: Train=%v, Validation=%v, Holdout=%v",
		splits.Train, splits.Validation, splits.Holdout)
}

func TestRSI_RunRSILoop(t *testing.T) {
	dbPath := findDatabasePath()
	client := relate.NewClient(dbPath)
	gr := grader.NewGrader(25000)

	engine := NewRSIEngine(client, gr, 50)
	report, err := engine.RunRSILoop(1)
	if err != nil {
		t.Fatalf("RSI loop failed: %v", err)
	}

	if report.LearnedTacticsCount == 0 {
		t.Errorf("Expected learned tactics count > 0, got %d", report.LearnedTacticsCount)
	}

	t.Logf("RSI Report: Learned %d tactics. Baseline WinRate=%.1f%% vs RSI WinRate=%.1f%%",
		report.LearnedTacticsCount, report.BaselineHoldout.WinRate*100, report.ImprovedHoldout.WinRate*100)
}

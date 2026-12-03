package rsi

import (
	"fmt"
	"sort"
	"time"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/grader"
	"zoo-eval/pkg/policy"
	"zoo-eval/pkg/relate"
)

type CurriculumSplits struct {
	Train      []int `json:"train"`
	Validation []int `json:"validation"`
	Holdout    []int `json:"holdout"`
}

type BenchmarkResult struct {
	PolicyName          string  `json:"policyName"`
	Split               string  `json:"split"`
	TotalEpisodes       int     `json:"totalEpisodes"`
	Wins                int     `json:"wins"`
	WinRate             float64 `json:"winRate"`
	AvgMoves            float64 `json:"avgMoves"`
	TotalStatesExplored int     `json:"totalStatesExplored"`
	ElapsedMs           float64 `json:"elapsedMs"`
}

type RSIReport struct {
	LearnedTacticsCount int             `json:"learnedTacticsCount"`
	Splits              CurriculumSplits `json:"splits"`
	BaselineHoldout     BenchmarkResult `json:"baselineHoldout"`
	ImprovedHoldout     BenchmarkResult `json:"improvedHoldout"`
	ValidationBenchmark BenchmarkResult `json:"validationBenchmark"`
	CypherScript        string          `json:"cypherScript,omitempty"`
}

type RSIEngine struct {
	Client   *relate.Client
	Grader   *grader.Grader
	MaxSteps int
	Tactics  *policy.TacticStore
}

func NewRSIEngine(client *relate.Client, gr *grader.Grader, maxSteps int) *RSIEngine {
	if maxSteps <= 0 {
		maxSteps = 50
	}
	return &RSIEngine{
		Client:   client,
		Grader:   gr,
		MaxSteps: maxSteps,
		Tactics:  policy.NewTacticStore(),
	}
}

type gradedLvl struct {
	id    int
	score float64
}

func (e *RSIEngine) ComputeSplits() (*CurriculumSplits, error) {
	levels, err := e.Client.FetchLevels()
	if err != nil {
		return nil, fmt.Errorf("failed to fetch levels: %w", err)
	}

	solvable := make([]gradedLvl, 0)
	for _, l := range levels {
		st, err := e.Client.LoadLevelState(l.ID)
		if err != nil {
			continue
		}
		gr, err := e.Grader.Grade(st)
		if err == nil && gr.Solvable {
			solvable = append(solvable, gradedLvl{id: l.ID, score: gr.DifficultyScore})
		}
	}

	if len(solvable) < 3 {
		return nil, fmt.Errorf("need at least 3 solvable levels to create curriculum splits, got %d", len(solvable))
	}

	// Sort by difficulty score ascending
	sort.Slice(solvable, func(i, j int) bool {
		return solvable[i].score < solvable[j].score
	})

	n := len(solvable)
	// Split roughly: 25% Train (lowest difficulty), 40% Validation, 35% Holdout (highest difficulty)
	trainCount := max(1, n/4)
	valCount := max(1, n*2/5)
	if trainCount+valCount >= n {
		trainCount = 1
		valCount = 1
	}

	splits := &CurriculumSplits{
		Train:      make([]int, 0, trainCount),
		Validation: make([]int, 0, valCount),
		Holdout:    make([]int, 0, n-(trainCount+valCount)),
	}

	for i, l := range solvable {
		if i < trainCount {
			splits.Train = append(splits.Train, l.id)
		} else if i < trainCount+valCount {
			splits.Validation = append(splits.Validation, l.id)
		} else {
			splits.Holdout = append(splits.Holdout, l.id)
		}
	}

	return splits, nil
}

func (e *RSIEngine) RunEpisode(pol policy.Policy, initial *game.State) (bool, int, []game.Action) {
	curr := initial.Clone()
	trace := make([]game.Action, 0, e.MaxSteps)

	for step := 0; step < e.MaxSteps; step++ {
		if curr.IsVictory() {
			return true, step, trace
		}

		act, err := pol.SelectAction(curr)
		if err != nil {
			return false, step, trace // No legal moves or stuck
		}

		if err := curr.ApplyAction(act); err != nil {
			return false, step, trace
		}

		trace = append(trace, act)
	}

	return curr.IsVictory(), e.MaxSteps, trace
}

func (e *RSIEngine) EvaluatePolicy(pol policy.Policy, levelIDs []int, splitName string) *BenchmarkResult {
	start := time.Now()
	res := &BenchmarkResult{
		PolicyName:    pol.Name(),
		Split:         splitName,
		TotalEpisodes: len(levelIDs),
	}

	totalMoves := 0
	for _, id := range levelIDs {
		st, err := e.Client.LoadLevelState(id)
		if err != nil {
			continue
		}

		won, moves, _ := e.RunEpisode(pol, st)
		if won {
			res.Wins++
			totalMoves += moves
		} else {
			totalMoves += e.MaxSteps
		}
	}

	if res.TotalEpisodes > 0 {
		res.WinRate = float64(res.Wins) / float64(res.TotalEpisodes)
		res.AvgMoves = float64(totalMoves) / float64(res.TotalEpisodes)
	}
	res.ElapsedMs = float64(time.Since(start).Microseconds()) / 1000.0

	return res
}

func (e *RSIEngine) RunRSILoop(trainIterations int) (*RSIReport, error) {
	splits, err := e.ComputeSplits()
	if err != nil {
		return nil, err
	}

	// 1. Evaluate Cold Baseline on Holdout
	basePolicy := policy.NewHeuristicPolicy(nil, 42)
	baseHoldout := e.EvaluatePolicy(basePolicy, splits.Holdout, "Holdout")

	// 2. Training Loop: Induce Tactics from Train split
	for iter := 0; iter < trainIterations; iter++ {
		for _, trainID := range splits.Train {
			st, err := e.Client.LoadLevelState(trainID)
			if err != nil {
				continue
			}

			// Run with heuristic or exploratory MCTS to find solutions
			gr, err := e.Grader.Grade(st)
			if err == nil && gr.Solvable && len(gr.OptimalPath) > 0 {
				// Learn optimal patterns from solved traces
				e.Tactics.LearnFromTrace(gr.OptimalPath, true)
			}
		}
	}

	// 3. Evaluate on Validation split
	rsiPolicy := policy.NewHeuristicPolicy(e.Tactics, 42)
	valRes := e.EvaluatePolicy(rsiPolicy, splits.Validation, "Validation")

	// 4. Final Evaluation on unseen Holdout split
	improvedHoldout := e.EvaluatePolicy(rsiPolicy, splits.Holdout, "Holdout")

	report := &RSIReport{
		LearnedTacticsCount: len(e.Tactics.Patterns),
		Splits:              *splits,
		BaselineHoldout:     *baseHoldout,
		ImprovedHoldout:     *improvedHoldout,
		ValidationBenchmark: *valRes,
		CypherScript:        e.Tactics.ExportCypher(),
	}

	return report, nil
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

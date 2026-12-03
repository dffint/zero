package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"sort"
	"zoo-eval/pkg/evolve"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/grader"
	"zoo-eval/pkg/policy"
	"zoo-eval/pkg/relate"
	"zoo-eval/pkg/rsi"
)

func defaultDBPath() string {
	candidates := []string{
		"zoo-web/data/zoo-escape.rl",
		"../zoo-web/data/zoo-escape.rl",
		"../../zoo-web/data/zoo-escape.rl",
		"zoo-escape/data/zoo-escape.rl",
		"../zoo-escape/data/zoo-escape.rl",
		"../../zoo-escape/data/zoo-escape.rl",
	}
	for _, c := range candidates {
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	return candidates[0]
}

func printHelp() {
	fmt.Println("zoo-eval: Cognitive Difficulty Grader, RSI Benchmarking & Level Evolver")
	fmt.Println("\nUsage:")
	fmt.Println("  zoo-eval <command> [options]")
	fmt.Println("\nCommands:")
	fmt.Println("  grade    Grade levels by 4D cognitive difficulty and order into curriculum")
	fmt.Println("  rsi      Run Recursive Self-Improvement benchmark (Train -> Validate -> Holdout)")
	fmt.Println("  compare  Compare Random vs Cold Heuristic vs RSI Tactics vs MCTS")
	fmt.Println("  evolve   Selectively evolve a level toward a target cognitive difficulty score")
	fmt.Println("\nRun 'zoo-eval <command> -h' for command options.")
}

func main() {
	if len(os.Args) < 2 {
		printHelp()
		os.Exit(1)
	}

	cmd := os.Args[1]
	switch cmd {
	case "grade":
		runGrade(os.Args[2:])
	case "rsi":
		runRSI(os.Args[2:])
	case "compare":
		runCompare(os.Args[2:])
	case "evolve":
		runEvolve(os.Args[2:])
	case "-h", "--help", "help":
		printHelp()
	default:
		fmt.Fprintf(os.Stderr, "Unknown command '%s'\n\n", cmd)
		printHelp()
		os.Exit(1)
	}
}

func runGrade(args []string) {
	fs := flag.NewFlagSet("grade", flag.ExitOnError)
	dbPath := fs.String("db", defaultDBPath(), "Path to .rl database file")
	levelID := fs.Int("level", 0, "Specific level ID to grade (0 for all)")
	jsonOut := fs.Bool("json", false, "Output results as JSON")
	maxStates := fs.Int("max-states", 100000, "Maximum states to explore in BFS")
	_ = fs.Parse(args)

	client := relate.NewClient(*dbPath)
	gr := grader.NewGrader(*maxStates)

	if *levelID > 0 {
		st, err := client.LoadLevelState(*levelID)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error loading level %d: %v\n", *levelID, err)
			os.Exit(1)
		}
		grade, err := gr.Grade(st)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error grading level %d: %v\n", *levelID, err)
			os.Exit(1)
		}

		if *jsonOut {
			data, _ := json.MarshalIndent(grade, "", "  ")
			fmt.Println(string(data))
			return
		}

		fmt.Printf("=== Cognitive Grade: Level %d (%s) ===\n", st.LevelID, st.LevelTitle)
		fmt.Printf("  Solvable:           %t\n", grade.Solvable)
		fmt.Printf("  Difficulty Score:   %.1f / 10.0\n", grade.DifficultyScore)
		fmt.Printf("  Optimal Moves:      %d (Par: %d)\n", grade.MinSolutionMoves, st.ParMoves)
		fmt.Printf("  Reachable States:   %d\n", grade.ReachableStates)
		fmt.Printf("  Deadlock States:    %d\n", grade.Deadlocks)
		fmt.Printf("  Chokepoints:        %d\n", grade.Chokepoints)
		fmt.Printf("  Max Branching:      %d\n", grade.MaxBranchingFactor)
		fmt.Printf("  Avg Branching:      %.2f\n", grade.AvgBranchingFactor)
		if grade.Solvable && len(grade.OptimalPath) > 0 {
			fmt.Println("\nOptimal Solution Trace:")
			for i, act := range grade.OptimalPath {
				fmt.Printf("  %2d. %s\n", i+1, act)
			}
		}
		return
	}

	// Grade all levels
	levels, err := client.FetchLevels()
	if err != nil {
		fmt.Fprintf(os.Stderr, "Error fetching levels: %v\n", err)
		os.Exit(1)
	}

	grades := make([]*grader.LevelGrade, 0, len(levels))
	for _, meta := range levels {
		st, err := client.LoadLevelState(meta.ID)
		if err != nil {
			continue
		}
		grade, err := gr.Grade(st)
		if err != nil {
			continue
		}
		grade.LevelTitle = meta.Title
		grades = append(grades, grade)
	}

	// Sort solvable levels first by difficulty score ascending
	sort.Slice(grades, func(i, j int) bool {
		if grades[i].Solvable != grades[j].Solvable {
			return grades[i].Solvable // Solvable first
		}
		return grades[i].DifficultyScore < grades[j].DifficultyScore
	})

	if *jsonOut {
		data, _ := json.MarshalIndent(grades, "", "  ")
		fmt.Println(string(data))
		return
	}

	fmt.Println("=======================================================================================================")
	fmt.Printf("%-5s | %-5s | %-8s | %-5s | %-7s | %-9s | %-11s | %s\n",
		"Lvl", "Score", "Solvable", "Moves", "States", "Deadlocks", "Chokepoints", "Title")
	fmt.Println("------+-------+----------+-------+---------+-----------+-------------+--------------------------------")
	for _, g := range grades {
		status := "✓ YES"
		if !g.Solvable {
			status = "✗ NO"
		}
		fmt.Printf("%-5d | %5.1f | %-8s | %-5d | %-7d | %-9d | %-11d | %s\n",
			g.LevelID, g.DifficultyScore, status, g.MinSolutionMoves, g.ReachableStates, g.Deadlocks, g.Chokepoints, g.LevelTitle)
	}
	fmt.Println("=======================================================================================================")
}

func runRSI(args []string) {
	fs := flag.NewFlagSet("rsi", flag.ExitOnError)
	dbPath := fs.String("db", defaultDBPath(), "Path to .rl database file")
	trainIters := fs.Int("iters", 1, "RSI training iterations")
	tacticsOut := fs.String("tactics-out", "", "Export learned tactics to Cypher file")
	_ = fs.Parse(args)

	client := relate.NewClient(*dbPath)
	gr := grader.NewGrader(100000)
	engine := rsi.NewRSIEngine(client, gr, 50)

	fmt.Println("🚀 Initializing Recursive Self-Improvement (RSI) Benchmark...")
	report, err := engine.RunRSILoop(*trainIters)
	if err != nil {
		fmt.Fprintf(os.Stderr, "RSI run failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Println("\n📊 Cognitive Curriculum Splits:")
	fmt.Printf("  Train Levels      (Lowest Difficulty): %v\n", report.Splits.Train)
	fmt.Printf("  Validation Levels (Medium Difficulty): %v\n", report.Splits.Validation)
	fmt.Printf("  Holdout Levels    (Hardest Difficulty):%v\n", report.Splits.Holdout)

	fmt.Printf("\n🧠 Self-Improvement Phase:\n")
	fmt.Printf("  Induced %d :TacticPattern nodes from training traces.\n", report.LearnedTacticsCount)

	fmt.Println("\n📈 Generalization Benchmark on Unseen Holdout Levels:")
	fmt.Println("====================================================================")
	fmt.Printf("%-24s | %-8s | %-10s | %-9s\n", "Policy", "Win Rate", "Avg Moves", "Time (ms)")
	fmt.Println("-------------------------+----------+------------+----------")
	fmt.Printf("%-24s | %7.1f%% | %10.1f | %9.1f\n",
		report.BaselineHoldout.PolicyName,
		report.BaselineHoldout.WinRate*100,
		report.BaselineHoldout.AvgMoves,
		report.BaselineHoldout.ElapsedMs)
	fmt.Printf("%-24s | %7.1f%% | %10.1f | %9.1f\n",
		report.ImprovedHoldout.PolicyName,
		report.ImprovedHoldout.WinRate*100,
		report.ImprovedHoldout.AvgMoves,
		report.ImprovedHoldout.ElapsedMs)
	fmt.Println("====================================================================")

	if *tacticsOut != "" {
		if err := os.WriteFile(*tacticsOut, []byte(report.CypherScript), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "Failed to write tactics cypher: %v\n", err)
		} else {
			fmt.Printf("💾 Exported %d tactic patterns to: %s\n", report.LearnedTacticsCount, *tacticsOut)
		}
	}
}

func runCompare(args []string) {
	fs := flag.NewFlagSet("compare", flag.ExitOnError)
	dbPath := fs.String("db", defaultDBPath(), "Path to .rl database file")
	mctsIters := fs.Int("mcts-iters", 80, "MCTS iterations per action")
	_ = fs.Parse(args)

	client := relate.NewClient(*dbPath)
	gr := grader.NewGrader(100000)
	engine := rsi.NewRSIEngine(client, gr, 50)

	splits, err := engine.ComputeSplits()
	if err != nil {
		fmt.Fprintf(os.Stderr, "Failed to compute splits: %v\n", err)
		os.Exit(1)
	}

	// Train tactics
	for _, tid := range splits.Train {
		st, err := client.LoadLevelState(tid)
		if err == nil {
			g, err := gr.Grade(st)
			if err == nil && g.Solvable {
				engine.Tactics.LearnFromTrace(g.OptimalPath, true)
			}
		}
	}

	testLevels := append(splits.Validation, splits.Holdout...)

	policies := []policy.Policy{
		policy.NewRandomPolicy(42),
		policy.NewHeuristicPolicy(nil, 42),
		policy.NewHeuristicPolicy(engine.Tactics, 42),
		policy.NewMCTSPolicy(*mctsIters, 12, nil, 42),
		policy.NewMCTSPolicy(*mctsIters, 12, engine.Tactics, 42),
	}

	fmt.Println("🥊 Running Side-by-Side Policy Comparison Benchmark:")
	fmt.Println("====================================================================")
	fmt.Printf("%-24s | %-8s | %-10s | %-9s\n", "Policy", "Win Rate", "Avg Moves", "Time (ms)")
	fmt.Println("-------------------------+----------+------------+----------")

	for _, p := range policies {
		res := engine.EvaluatePolicy(p, testLevels, "Eval")
		fmt.Printf("%-24s | %7.1f%% | %10.1f | %9.1f\n",
			res.PolicyName, res.WinRate*100, res.AvgMoves, res.ElapsedMs)
	}
	fmt.Println("====================================================================")
}

func runEvolve(args []string) {
	fs := flag.NewFlagSet("evolve", flag.ExitOnError)
	target := fs.Float64("target", 4.5, "Target difficulty score (1.0 - 10.0)")
	generations := fs.Int("generations", 15, "Evolutionary generations")
	popSize := fs.Int("pop-size", 6, "Population size per generation")
	outFile := fs.String("out", "", "Export evolved level Cypher to file")
	_ = fs.Parse(args)

	// Create seed level
	seed := game.NewState(100, "Base Enclosure", 4)
	seed.AddZone("Quarantine", false)
	seed.AddZone("Courtyard", false)
	seed.AddZone("Freedom", true)
	seed.AddAnimal("Milo", "Monkey", "climber", "Quarantine")
	seed.AddConnection("Quarantine", "Courtyard", false, "", "")
	seed.AddConnection("Courtyard", "Freedom", false, "", "")

	gr := grader.NewGrader(20000)
	evolver := evolve.NewEvolver(gr, 42)

	fmt.Printf("🧬 Evolving level towards Target Difficulty: %.1f (Generations: %d, Pop: %d)...\n",
		*target, *generations, *popSize)

	res, err := evolver.Evolve(seed, *target, *generations, *popSize)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Evolution failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("\n🎉 Evolution Completed in %d generations!\n", res.Generations)
	fmt.Printf("  Final Score:     %.1f / 10.0 (Target: %.1f)\n", res.Grade.DifficultyScore, *target)
	fmt.Printf("  Solvable:        %t\n", res.Grade.Solvable)
	fmt.Printf("  Optimal Depth:   %d moves\n", res.Grade.MinSolutionMoves)
	fmt.Printf("  State Space:     %d reachable states\n", res.Grade.ReachableStates)
	fmt.Printf("  Chokepoints:     %d\n", res.Grade.Chokepoints)

	cypher := res.ToCypher()
	if *outFile != "" {
		if err := os.WriteFile(*outFile, []byte(cypher), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "Failed to write cypher file: %v\n", err)
		} else {
			fmt.Printf("💾 Saved evolved level Cypher to: %s\n", *outFile)
		}
	} else {
		fmt.Println("\nGenerated RelateDB Cypher Definition:")
		fmt.Println("-------------------------------------")
		fmt.Println(cypher)
	}
}

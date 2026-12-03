package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"sort"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/generate"
	"zoo-eval/pkg/grader"
	"zoo-eval/pkg/relate"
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
	fmt.Println("zoo-eval: Cognitive Difficulty Grader & Procedural Level Generator")
	fmt.Println("\nUsage:")
	fmt.Println("  zoo-eval <command> [options]")
	fmt.Println("\nCommands:")
	fmt.Println("  grade     Grade levels by 4D cognitive difficulty, verify solvability & compute par")
	fmt.Println("  generate  Synthesize a procedural level targeted at a specific cognitive difficulty")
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
	case "generate":
		runGenerate(os.Args[2:])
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

func runGenerate(args []string) {
	fs := flag.NewFlagSet("generate", flag.ExitOnError)
	target := fs.Float64("target", 4.5, "Target difficulty score (1.0 - 10.0)")
	generations := fs.Int("generations", 15, "Evolutionary generations")
	popSize := fs.Int("pop-size", 6, "Population size per generation")
	levelID := fs.Int("id", 100, "Level ID for generated level")
	outFile := fs.String("out", "", "Export generated level Cypher to file")
	_ = fs.Parse(args)

	// Create seed level
	seed := game.NewState(*levelID, "Base Enclosure", 4)
	seed.AddZone("Quarantine", false)
	seed.AddZone("Courtyard", false)
	seed.AddZone("Freedom", true)
	seed.AddAnimal("Milo", "Monkey", "climber", "Quarantine")
	seed.AddConnection("Quarantine", "Courtyard", false, "", "")
	seed.AddConnection("Courtyard", "Freedom", false, "", "")

	gr := grader.NewGrader(20000)
	generator := generate.NewGenerator(gr, 42)

	fmt.Printf("🧬 Generating level towards Target Difficulty: %.1f (Generations: %d, Pop: %d)...\n",
		*target, *generations, *popSize)

	res, err := generator.Generate(seed, *target, *generations, *popSize)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Generation failed: %v\n", err)
		os.Exit(1)
	}

	fmt.Printf("\n🎉 Generation Completed in %d generations!\n", res.Generations)
	fmt.Printf("  Final Score:     %.1f / 10.0 (Target: %.1f)\n", res.Grade.DifficultyScore, *target)
	fmt.Printf("  Solvable:        %t\n", res.Grade.Solvable)
	fmt.Printf("  Optimal Moves:   %d\n", res.Grade.MinSolutionMoves)
	fmt.Printf("  Reachable States:%d\n", res.Grade.ReachableStates)
	fmt.Printf("  Chokepoints:     %d\n", res.Grade.Chokepoints)

	cypher := res.ToCypher()
	if *outFile != "" {
		if err := os.WriteFile(*outFile, []byte(cypher), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "Failed to write cypher file: %v\n", err)
			os.Exit(1)
		}
		fmt.Printf("\n💾 Saved Cypher level to: %s\n", *outFile)
	} else {
		fmt.Println("\nGenerated Cypher Level:")
		fmt.Println("--------------------------------------------------------------------")
		fmt.Println(cypher)
	}
}

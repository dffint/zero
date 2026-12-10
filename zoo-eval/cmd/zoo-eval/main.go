package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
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
	}
	for _, c := range candidates {
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	return candidates[0]
}

func defaultSeedDBPath() string {
	candidates := []string{
		"zoo-web/data/zoo-seed.rl",
		"../zoo-web/data/zoo-seed.rl",
		"../../zoo-web/data/zoo-seed.rl",
	}
	for _, c := range candidates {
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	return candidates[0]
}

func defaultOutPath() string {
	dirs := []string{
		"zoo-web/levels",
		"../zoo-web/levels",
		"../../zoo-web/levels",
	}
	re := regexp.MustCompile(`^level-(\d+)\.cypher$`)
	for _, d := range dirs {
		if _, err := os.Stat(d); err != nil {
			continue
		}
		used := make(map[int]bool)
		entries, err := os.ReadDir(d)
		if err == nil {
			for _, e := range entries {
				if e.IsDir() {
					continue
				}
				m := re.FindStringSubmatch(e.Name())
				if m == nil {
					continue
				}
				if id, err := strconv.Atoi(m[1]); err == nil {
					used[id] = true
				}
			}
		}
		// Prefer first free level-1xx, then any free >=100
		for id := 100; id < 200; id++ {
			if !used[id] {
				return filepath.Join(d, fmt.Sprintf("level-%d.cypher", id))
			}
		}
		for id := 200; id <= 999; id++ {
			if !used[id] {
				return filepath.Join(d, fmt.Sprintf("level-%d.cypher", id))
			}
		}
		// All used, fallback to level-100 to avoid silent failure
		return filepath.Join(d, "level-100.cypher")
	}
	return ""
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
	filePath := fs.String("file", "", "Path to standalone .cypher level file to grade")
	cypherStr := fs.String("cypher", "", "Raw Cypher level string to grade")
	levelID := fs.Int("level", 0, "Specific level ID to grade (0 for all)")
	jsonOut := fs.Bool("json", false, "Output results as JSON")
	maxStates := fs.Int("max-states", 100000, "Maximum states to explore in BFS")
	_ = fs.Parse(args)

	gr := grader.NewGrader(*maxStates)

	// Standalone file or raw cypher input
	if *filePath != "" || *cypherStr != "" {
		var st *game.State
		var err error
		if *filePath != "" {
			st, err = relate.LoadCypherFile(*filePath)
		} else {
			st, err = relate.LoadCypherString(*cypherStr)
		}
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error loading Cypher: %v\n", err)
			os.Exit(1)
		}

		grade, err := gr.Grade(st)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error grading state: %v\n", err)
			os.Exit(1)
		}

		if *jsonOut {
			data, _ := json.MarshalIndent(grade, "", "  ")
			fmt.Println(string(data))
			return
		}

		printSingleGrade(st, grade)
		return
	}

	client := relate.NewClient(*dbPath)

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

		printSingleGrade(st, grade)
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

func printSingleGrade(st *game.State, grade *grader.LevelGrade) {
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
}

func runGenerate(args []string) {
	fs := flag.NewFlagSet("generate", flag.ExitOnError)
	dbPath := fs.String("db", defaultDBPath(), "Path to .rl database file")
	seedDB := fs.String("seed-db", defaultSeedDBPath(), "Path to zoo-seed.rl catalog database")
	seedFile := fs.String("seed-file", "", "Path to standalone .cypher level file to evolve")
	target := fs.Float64("target", 4.5, "Target difficulty score (1.0 - 10.0)")
	generations := fs.Int("generations", 15, "Evolutionary generations")
	popSize := fs.Int("pop-size", 6, "Population size per generation")
	levelID := fs.Int("id", 0, "Level ID for generated level")
	squadSize := fs.Int("seed-squad", 1, "Squad size for seed (1-5 animals)")
	seedLevelID := fs.Int("seed-level", 0, "Upscale existing level ID from database")
	wantsChance := fs.Float64("wants-chance", 0.3, "Probability of barter/craving mutations (0.0 - 1.0)")
	outFile := fs.String("out", defaultOutPath(), "Export generated level Cypher to file")
	jsonOut := fs.Bool("json", false, "Output result metadata as JSON")
	_ = fs.Parse(args)

	// Auto-detect level ID from output file or first free slot if not explicitly set
	if *levelID == 0 {
		re := regexp.MustCompile(`level-(\d+)`)
		if *outFile != "" {
			if m := re.FindStringSubmatch(*outFile); len(m) > 1 {
				if id, err := strconv.Atoi(m[1]); err == nil {
					*levelID = id
				}
			}
		}
	}
	if *levelID == 0 {
		// Fallback to the ID embedded in the auto-detected default out path
		re := regexp.MustCompile(`level-(\d+)`)
		if m := re.FindStringSubmatch(*outFile); len(m) > 1 {
			if id, err := strconv.Atoi(m[1]); err == nil {
				*levelID = id
			}
		}
	}
	// Ensure we never keep the old hard-coded 100 when auto-detecting
	if *levelID == 100 && *outFile != "" {
		re := regexp.MustCompile(`level-(\d+)`)
		if m := re.FindStringSubmatch(*outFile); len(m) > 1 {
			if id, err := strconv.Atoi(m[1]); err == nil {
				*levelID = id
			}
		}
	}

	// Load motif and archetype catalog from zoo-seed.rl (or default)
	catalog, err := generate.LoadCatalogFromDatabase(*seedDB)
	if err != nil {
		catalog = generate.DefaultCatalog()
	}

	var seed *game.State
	if *seedFile != "" {
		var err error
		seed, err = relate.LoadCypherFile(*seedFile)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error loading seed file %s: %v\n", *seedFile, err)
			os.Exit(1)
		}
		if *levelID == 0 {
			*levelID = seed.LevelID
		}
		if !*jsonOut {
			fmt.Printf("🌱 Loaded seed from Cypher file '%s' (Par: %d, Animals: %d)\n",
				*seedFile, seed.ParMoves, len(seed.Animals))
		}
	} else if *seedLevelID > 0 {
		client := relate.NewClient(*dbPath)
		var err error
		seed, err = generate.LoadLevelSeed(client, *seedLevelID)
		if err != nil {
			fmt.Fprintf(os.Stderr, "Error loading seed level %d: %v\n", *seedLevelID, err)
			os.Exit(1)
		}
		if *levelID == 0 {
			*levelID = seed.LevelID
		}
		if !*jsonOut {
			fmt.Printf("🌱 Loaded seed from Level %d: '%s' (Par: %d, Animals: %d)\n",
				seed.LevelID, seed.LevelTitle, seed.ParMoves, len(seed.Animals))
		}
	} else {
		seed = generate.CreateSquadSeedWithCatalog(*levelID, *squadSize, catalog)
		if !*jsonOut {
			fmt.Printf("🌱 Initialized Squad %d Seed with %d animals from Catalog\n", *squadSize, len(seed.Animals))
		}
	}

	gr := grader.NewGrader(25000)

	// Auto-scale target for rich multi-animal puzzles if target left at default
	targetScore := *target
	seedGrade, _ := gr.Grade(seed)
	if *target == 4.5 && seedGrade != nil && seedGrade.DifficultyScore >= 3.8 {
		targetScore = math.Round((seedGrade.DifficultyScore+1.8)*10) / 10
		if targetScore > 9.5 {
			targetScore = 9.5
		}
	}

	generator := generate.NewGeneratorWithCatalog(gr, 42, *wantsChance, catalog)

	if !*jsonOut {
		fmt.Printf("🧬 Generating level towards Target Difficulty: %.1f (Generations: %d, Pop: %d, Wants: %.0f%%)...\n",
			targetScore, *generations, *popSize, *wantsChance*100)
	}

	res, err := generator.Generate(seed, targetScore, *generations, *popSize)
	if err != nil {
		fmt.Fprintf(os.Stderr, "Generation failed: %v\n", err)
		os.Exit(1)
	}

	res.State.LevelID = *levelID
	cypher := res.ToCypher()
	if *outFile != "" {
		if err := os.WriteFile(*outFile, []byte(cypher), 0644); err != nil {
			fmt.Fprintf(os.Stderr, "Failed to write cypher file: %v\n", err)
			os.Exit(1)
		}
	}

	if *jsonOut {
		payload := map[string]interface{}{
			"solvable":         res.Grade.Solvable,
			"difficulty_score": res.Grade.DifficultyScore,
			"target_score":     targetScore,
			"generations":      res.Generations,
			"par_moves":        res.Grade.MinSolutionMoves,
			"reachable_states": res.Grade.ReachableStates,
			"chokepoints":      res.Grade.Chokepoints,
			"output_file":      *outFile,
			"cypher":           cypher,
		}
		data, _ := json.MarshalIndent(payload, "", "  ")
		fmt.Println(string(data))
		return
	}

	fmt.Printf("\n🎉 Generation Completed in %d generations!\n", res.Generations)
	fmt.Printf("  Final Score:     %.1f / 10.0 (Target: %.1f)\n", res.Grade.DifficultyScore, targetScore)
	fmt.Printf("  Solvable:        %t\n", res.Grade.Solvable)
	fmt.Printf("  Optimal Moves:   %d\n", res.Grade.MinSolutionMoves)
	fmt.Printf("  Reachable States:%d\n", res.Grade.ReachableStates)
	fmt.Printf("  Chokepoints:     %d\n", res.Grade.Chokepoints)

	if *outFile != "" {
		fmt.Printf("\n💾 Saved Cypher level to: %s\n", *outFile)
	} else {
		fmt.Println("\nGenerated Cypher Level:")
		fmt.Println("--------------------------------------------------------------------")
		fmt.Println(cypher)
	}
}

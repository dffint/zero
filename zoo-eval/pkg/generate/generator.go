package generate

import (
	"fmt"
	"math"
	"strings"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/grader"
)

type GenerateResult struct {
	State       *game.State        `json:"state"`
	Grade       *grader.LevelGrade `json:"grade"`
	Generations int                `json:"generations"`
	TargetScore float64            `json:"targetScore"`
}

type Generator struct {
	Grader  *grader.Grader
	Mutator *Mutator
}

func NewGenerator(gr *grader.Grader, seed int64, wantsChance float64) *Generator {
	return NewGeneratorWithCatalog(gr, seed, wantsChance, DefaultCatalog())
}

func NewGeneratorWithCatalog(gr *grader.Grader, seed int64, wantsChance float64, catalog *Catalog) *Generator {
	return &Generator{
		Grader:  gr,
		Mutator: NewMutatorWithCatalog(seed, wantsChance, catalog),
	}
}

func (g *Generator) Generate(seed *game.State, targetScore float64, generations, popSize int) (*GenerateResult, error) {
	if generations <= 0 {
		generations = 10
	}
	if popSize <= 0 {
		popSize = 5
	}

	bestState := seed
	bestGrade, err := g.Grader.Grade(seed)
	if err != nil {
		return nil, fmt.Errorf("failed to grade seed state: %w", err)
	}

	bestFitness := fitness(bestGrade, targetScore)

	for gen := 0; gen < generations; gen++ {
		// If close enough to target difficulty and solvable, stop early
		if bestGrade.Solvable && math.Abs(bestGrade.DifficultyScore-targetScore) <= 0.3 {
			return &GenerateResult{
				State:       bestState,
				Grade:       bestGrade,
				Generations: gen + 1,
				TargetScore: targetScore,
			}, nil
		}

		// Mutate population from bestState
		for i := 0; i < popSize; i++ {
			candidate, err := g.Mutator.Mutate(bestState)
			if err != nil {
				continue
			}

			grade, err := g.Grader.Grade(candidate)
			if err != nil || !grade.Solvable {
				continue
			}

			fit := fitness(grade, targetScore)
			if fit > bestFitness {
				bestFitness = fit
				bestState = candidate
				bestGrade = grade
			}
		}
	}

	return &GenerateResult{
		State:       bestState,
		Grade:       bestGrade,
		Generations: generations,
		TargetScore: targetScore,
	}, nil
}

func fitness(g *grader.LevelGrade, target float64) float64 {
	if !g.Solvable {
		return 0.0
	}
	diff := math.Abs(g.DifficultyScore - target)
	return 1.0 / (1.0 + diff)
}

func zoneEmoji(name string, isExit bool) string {
	if isExit {
		return "🚪"
	}
	lower := strings.ToLower(name)
	switch {
	case strings.Contains(lower, "water") || strings.Contains(lower, "tank") || strings.Contains(lower, "pool"):
		return "💧"
	case strings.Contains(lower, "plaza") || strings.Contains(lower, "fountain"):
		return "⛲"
	case strings.Contains(lower, "corridor") || strings.Contains(lower, "hall"):
		return "🏛️"
	case strings.Contains(lower, "courtyard") || strings.Contains(lower, "garden"):
		return "🌸"
	case strings.Contains(lower, "savanna") || strings.Contains(lower, "yard"):
		return "🌾"
	case strings.Contains(lower, "maintenance") || strings.Contains(lower, "shed"):
		return "🔧"
	case strings.Contains(lower, "quarantine") || strings.Contains(lower, "enclosure"):
		return "🌿"
	default:
		return "🌿"
	}
}

func animalEmoji(species string) string {
	lower := strings.ToLower(species)
	switch {
	case strings.Contains(lower, "monkey") || strings.Contains(lower, "primate") || strings.Contains(lower, "ape"):
		return "🐒"
	case strings.Contains(lower, "octopus") || strings.Contains(lower, "squid"):
		return "🐙"
	case strings.Contains(lower, "elephant"):
		return "🐘"
	case strings.Contains(lower, "raccoon"):
		return "🦝"
	case strings.Contains(lower, "penguin"):
		return "🐧"
	default:
		return "🐾"
	}
}

func itemEmoji(name string) string {
	lower := strings.ToLower(name)
	switch {
	case strings.Contains(lower, "snack") || strings.Contains(lower, "peanut"):
		return "🥜"
	case strings.Contains(lower, "banana"):
		return "🍌"
	case strings.Contains(lower, "fish"):
		return "🐟"
	case strings.Contains(lower, "apple"):
		return "🍎"
	case strings.Contains(lower, "cheese"):
		return "🧀"
	case strings.Contains(lower, "card") || strings.Contains(lower, "pass"):
		return "🪪"
	default:
		return "🔑"
	}
}

func (r *GenerateResult) ToCypher() string {
	var sb strings.Builder
	lvlID := r.State.LevelID
	if lvlID <= 0 {
		lvlID = 100
	}
	title := fmt.Sprintf("Procedural Tier %.1f Facility", r.Grade.DifficultyScore)

	sb.WriteString(fmt.Sprintf("// ==========================================\n"))
	sb.WriteString(fmt.Sprintf("// Zoo Escape - Level %d: %s\n", lvlID, title))
	sb.WriteString(fmt.Sprintf("// Difficulty: %.1f/10.0 | Par: %d moves\n", r.Grade.DifficultyScore, r.Grade.MinSolutionMoves))
	sb.WriteString(fmt.Sprintf("// ==========================================\n\n"))
	sb.WriteString("MATCH (n) DETACH DELETE n;\n")
	sb.WriteString(fmt.Sprintf("CREATE (l:Level {id: %d, title: '%s', parMoves: %d});\n",
		lvlID, title, r.Grade.MinSolutionMoves))

	// 1. Zones
	for _, z := range r.State.Zones {
		sb.WriteString(fmt.Sprintf("CREATE (z:Zone {name: '%s', emoji: '%s', isExit: %t});\n",
			z.Name, zoneEmoji(z.Name, z.IsExit), z.IsExit))
	}

	// 2. Animals
	for _, a := range r.State.Animals {
		sb.WriteString(fmt.Sprintf("CREATE (a:Animal {name: '%s', emoji: '%s', species: '%s', trait: '%s', escaped: false});\n",
			a.Name, animalEmoji(a.Species), a.Species, a.Trait))
	}

	// 3. Items
	for _, it := range r.State.Items {
		sb.WriteString(fmt.Sprintf("CREATE (i:Item {name: '%s', emoji: '%s', unlocks: '%s'});\n",
			it.Name, itemEmoji(it.Name), it.Unlocks))
	}

	// 4. Containers
	for _, c := range r.State.Containers {
		emoji := c.Emoji
		if emoji == "" {
			emoji = game.DefaultContainerEmoji(c.Name)
		}
		sb.WriteString(fmt.Sprintf("CREATE (c:Container {name: '%s', emoji: '%s', lockType: '%s', locked: %t});\n",
			c.Name, emoji, c.LockType, c.Locked))
	}

	// 5. Animal placements, inventory & cravings (now that all items & zones exist)
	for _, a := range r.State.Animals {
		sb.WriteString(fmt.Sprintf("MATCH (a:Animal {name: '%s'}), (z:Zone {name: '%s'}) CREATE (a)-[:IN_ZONE]->(z);\n",
			a.Name, a.Zone))
		for _, carried := range a.Inventory {
			sb.WriteString(fmt.Sprintf("MATCH (a:Animal {name: '%s'}), (i:Item {name: '%s'}) CREATE (a)-[:CARRIES]->(i);\n",
				a.Name, carried))
		}
		if a.Wants != "" {
			sb.WriteString(fmt.Sprintf("MATCH (a:Animal {name: '%s'}), (i:Item {name: '%s'}) CREATE (a)-[:WANTS]->(i);\n",
				a.Name, a.Wants))
		}
	}

	// 6. Floor item placements
	for _, it := range r.State.Items {
		if it.Zone != "" {
			sb.WriteString(fmt.Sprintf("MATCH (i:Item {name: '%s'}), (z:Zone {name: '%s'}) CREATE (i)-[:IN_ZONE]->(z);\n",
				it.Name, it.Zone))
		}
	}

	// 7. Container placements & carried items
	for _, c := range r.State.Containers {
		sb.WriteString(fmt.Sprintf("MATCH (c:Container {name: '%s'}), (z:Zone {name: '%s'}) CREATE (c)-[:IN_ZONE]->(z);\n",
			c.Name, c.Zone))
		for _, carried := range c.Carries {
			sb.WriteString(fmt.Sprintf("MATCH (c:Container {name: '%s'}), (i:Item {name: '%s'}) CREATE (c)-[:CARRIES]->(i);\n",
				c.Name, carried))
		}
	}

	seenConns := make(map[string]bool)
	for _, conn := range r.State.Connections {
		pairKey := fmt.Sprintf("%s--%s", conn.From, conn.To)
		revKey := fmt.Sprintf("%s--%s", conn.To, conn.From)
		if seenConns[pairKey] || seenConns[revKey] {
			continue
		}
		seenConns[pairKey] = true

		icon := "🚪"
		if !conn.Locked {
			icon = "🚶"
			if conn.Trait == "aquatic" {
				icon = "💧"
			} else if conn.Trait == "climber" {
				icon = "🧗"
			}
		}

		sb.WriteString(fmt.Sprintf(
			"MATCH (from:Zone {name: '%s'}), (to:Zone {name: '%s'}) CREATE (from)-[:CONNECTS_TO {icon: '%s', locked: %t, lockType: '%s', trait: '%s'}]->(to);\n",
			conn.From, conn.To, icon, conn.Locked, conn.LockType, conn.Trait,
		))
	}

	return sb.String()
}

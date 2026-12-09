package generate

import (
	"fmt"
	"math"
	"sort"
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
			RepairInvariants(candidate)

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

	RepairInvariants(bestState)
	if regrade, err := g.Grader.Grade(bestState); err == nil && regrade.Solvable {
		bestGrade = regrade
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

	// sb.WriteString(fmt.Sprintf("// ==========================================\n"))
	// sb.WriteString(fmt.Sprintf("// Zoo Escape - Level %d: %s\n", lvlID, title))
	// sb.WriteString(fmt.Sprintf("// Difficulty: %.1f/10.0 | Par: %d moves\n", r.Grade.DifficultyScore, r.Grade.MinSolutionMoves))
	// sb.WriteString(fmt.Sprintf("// ==========================================\n\n"))
	sb.WriteString("MATCH (n) DETACH DELETE n;\n")
	sb.WriteString("CREATE\n")

	var elements []string

	// Level metadata
	elements = append(elements, fmt.Sprintf("  (lvl:Level {id: %d, title: '%s', parMoves: %d})",
		lvlID, title, r.Grade.MinSolutionMoves))

	// 1. Zones (sorted for determinism)
	zoneNames := make([]string, 0, len(r.State.Zones))
	for name := range r.State.Zones {
		zoneNames = append(zoneNames, name)
	}
	sort.Strings(zoneNames)

	zoneAlias := make(map[string]string)
	for idx, name := range zoneNames {
		z := r.State.Zones[name]
		alias := fmt.Sprintf("z%d", idx)
		zoneAlias[z.Name] = alias
		elements = append(elements, fmt.Sprintf("  (%s:Zone {name: '%s', emoji: '%s', isExit: %t})",
			alias, z.Name, zoneEmoji(z.Name, z.IsExit), z.IsExit))
	}

	// 2. Animals (sorted for determinism)
	animalNames := make([]string, 0, len(r.State.Animals))
	for name := range r.State.Animals {
		animalNames = append(animalNames, name)
	}
	sort.Strings(animalNames)

	animalAlias := make(map[string]string)
	for idx, name := range animalNames {
		a := r.State.Animals[name]
		alias := fmt.Sprintf("a%d", idx)
		animalAlias[a.Name] = alias
		elements = append(elements, fmt.Sprintf("  (%s:Animal {name: '%s', emoji: '%s', species: '%s', trait: '%s', escaped: false})",
			alias, a.Name, animalEmoji(a.Species), a.Species, a.Trait))
	}

	// 3. Items (sorted for determinism)
	itemNames := make([]string, 0, len(r.State.Items))
	for name := range r.State.Items {
		itemNames = append(itemNames, name)
	}
	sort.Strings(itemNames)

	itemAlias := make(map[string]string)
	for idx, name := range itemNames {
		it := r.State.Items[name]
		alias := fmt.Sprintf("i%d", idx)
		itemAlias[it.Name] = alias
		elements = append(elements, fmt.Sprintf("  (%s:Item {name: '%s', emoji: '%s', unlocks: '%s'})",
			alias, it.Name, itemEmoji(it.Name), it.Unlocks))
	}

	// 4. Containers (sorted for determinism)
	containerNames := make([]string, 0, len(r.State.Containers))
	for name := range r.State.Containers {
		containerNames = append(containerNames, name)
	}
	sort.Strings(containerNames)

	containerAlias := make(map[string]string)
	for idx, name := range containerNames {
		c := r.State.Containers[name]
		alias := fmt.Sprintf("c%d", idx)
		containerAlias[c.Name] = alias
		emoji := c.Emoji
		if emoji == "" {
			emoji = game.DefaultContainerEmoji(c.Name)
		}
		elements = append(elements, fmt.Sprintf("  (%s:Container {name: '%s', emoji: '%s', lockType: '%s', locked: %t})",
			alias, c.Name, emoji, c.LockType, c.Locked))
	}

	// 5. Animal placements, inventory & cravings
	for _, name := range animalNames {
		a := r.State.Animals[name]
		aAlias := animalAlias[a.Name]
		if zAlias, ok := zoneAlias[a.Zone]; ok {
			elements = append(elements, fmt.Sprintf("  (%s)-[:IN_ZONE]->(%s)", aAlias, zAlias))
		}
		for _, carried := range a.Inventory {
			if iAlias, ok := itemAlias[carried]; ok {
				elements = append(elements, fmt.Sprintf("  (%s)-[:CARRIES]->(%s)", aAlias, iAlias))
			}
		}
		if a.Wants != "" {
			if iAlias, ok := itemAlias[a.Wants]; ok {
				elements = append(elements, fmt.Sprintf("  (%s)-[:WANTS]->(%s)", aAlias, iAlias))
			}
		}
	}

	// 6. Floor item placements
	for _, name := range itemNames {
		it := r.State.Items[name]
		if it.Zone != "" {
			if iAlias, ok := itemAlias[it.Name]; ok {
				if zAlias, ok := zoneAlias[it.Zone]; ok {
					elements = append(elements, fmt.Sprintf("  (%s)-[:IN_ZONE]->(%s)", iAlias, zAlias))
				}
			}
		}
	}

	// 7. Container placements & carried items
	for _, name := range containerNames {
		c := r.State.Containers[name]
		cAlias := containerAlias[c.Name]
		if zAlias, ok := zoneAlias[c.Zone]; ok {
			elements = append(elements, fmt.Sprintf("  (%s)-[:IN_ZONE]->(%s)", cAlias, zAlias))
		}
		for _, carried := range c.Carries {
			if iAlias, ok := itemAlias[carried]; ok {
				elements = append(elements, fmt.Sprintf("  (%s)-[:CARRIES]->(%s)", cAlias, iAlias))
			}
		}
	}

	// 8. Connections (Corridors and Passages)
	seenPairs := make(map[string]bool)

	// Sort connection keys for deterministic output
	connKeys := make([]string, 0, len(r.State.Connections))
	for k := range r.State.Connections {
		connKeys = append(connKeys, k)
	}
	sort.Strings(connKeys)

	for _, k := range connKeys {
		conn := r.State.Connections[k]
		fromAlias, fromOk := zoneAlias[conn.From]
		toAlias, toOk := zoneAlias[conn.To]
		if !fromOk || !toOk {
			continue
		}

		revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
		revConn, hasRev := r.State.Connections[revKey]

		isOneWay := conn.OneWay || !hasRev || (conn.Trait != "" && (!hasRev || revConn.Trait != conn.Trait))
		if isOneWay {
			// Emit directed edge explicitly
			icon := "➡️"
			if conn.Locked {
				icon = "🚪"
			} else if conn.Trait == "aquatic" {
				icon = "💧"
			} else if conn.Trait == "climber" {
				icon = "🧗"
			}
			oneWayProp := ""
			if conn.OneWay || !hasRev {
				oneWayProp = ", oneWay: true"
			}
			elements = append(elements, fmt.Sprintf(
				"  (%s)-[:CONNECTS_TO {icon: '%s', locked: %t, lockType: '%s', trait: '%s'%s}]->(%s)",
				fromAlias, icon, conn.Locked, conn.LockType, conn.Trait, oneWayProp, toAlias,
			))
			continue
		}

		// Bidirectional corridor: deduplicate so we only emit one undirected link
		pairKey := fmt.Sprintf("%s--%s", minStr(conn.From, conn.To), maxStr(conn.From, conn.To))
		if seenPairs[pairKey] {
			continue
		}
		seenPairs[pairKey] = true

		// If either direction is locked, synchronize the corridor
		locked := conn.Locked || revConn.Locked
		lockType := conn.LockType
		if lockType == "" && revConn.LockType != "" {
			lockType = revConn.LockType
		}
		trait := conn.Trait
		if trait == "" {
			trait = revConn.Trait
		}

		icon := "🚪"
		if !locked {
			icon = "🚶"
			if trait == "aquatic" {
				icon = "💧"
			} else if trait == "climber" {
				icon = "🧗"
			}
		}

		elements = append(elements, fmt.Sprintf(
			"  (%s)-[:CONNECTS_TO {icon: '%s', locked: %t, lockType: '%s', trait: '%s'}]->(%s)",
			fromAlias, icon, locked, lockType, trait, toAlias,
		))
	}

	sb.WriteString(strings.Join(elements, ",\n"))
	sb.WriteString(";\n")

	return sb.String()
}

func minStr(a, b string) string {
	if a < b {
		return a
	}
	return b
}

func maxStr(a, b string) string {
	if a > b {
		return a
	}
	return b
}

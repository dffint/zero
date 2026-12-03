package evolve

import (
	"fmt"
	"math"
	"strings"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/grader"
)

type EvolveResult struct {
	State       *game.State         `json:"state"`
	Grade       *grader.LevelGrade  `json:"grade"`
	Generations int                 `json:"generations"`
	TargetScore float64             `json:"targetScore"`
}

type Evolver struct {
	Grader  *grader.Grader
	Mutator *Mutator
}

func NewEvolver(gr *grader.Grader, seed int64) *Evolver {
	return &Evolver{
		Grader:  gr,
		Mutator: NewMutator(seed),
	}
}

func (e *Evolver) Evolve(seed *game.State, targetScore float64, generations, popSize int) (*EvolveResult, error) {
	if generations <= 0 {
		generations = 10
	}
	if popSize <= 0 {
		popSize = 5
	}

	bestState := seed
	bestGrade, err := e.Grader.Grade(seed)
	if err != nil {
		return nil, fmt.Errorf("failed to grade seed state: %w", err)
	}

	bestFitness := fitness(bestGrade, targetScore)

	for gen := 0; gen < generations; gen++ {
		// If close enough to target difficulty and solvable, stop early
		if bestGrade.Solvable && math.Abs(bestGrade.DifficultyScore-targetScore) <= 0.3 {
			return &EvolveResult{
				State:       bestState,
				Grade:       bestGrade,
				Generations: gen + 1,
				TargetScore: targetScore,
			}, nil
		}

		// Mutate population from bestState
		for i := 0; i < popSize; i++ {
			candidate, err := e.Mutator.Mutate(bestState)
			if err != nil {
				continue
			}

			grade, err := e.Grader.Grade(candidate)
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

	return &EvolveResult{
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

func (r *EvolveResult) ToCypher() string {
	var sb strings.Builder
	lvlID := r.State.LevelID
	if lvlID <= 0 {
		lvlID = 999
	}
	title := fmt.Sprintf("Evolved Tier %.1f Facility", r.Grade.DifficultyScore)

	sb.WriteString(fmt.Sprintf("// Evolved Level %d (Score: %.1f)\n", lvlID, r.Grade.DifficultyScore))
	sb.WriteString(fmt.Sprintf("CREATE (l:Level {id: %d, title: '%s', parMoves: %d});\n",
		lvlID, title, r.Grade.MinSolutionMoves))

	for _, z := range r.State.Zones {
		sb.WriteString(fmt.Sprintf("CREATE (z:Zone {name: '%s', isExit: %t})-[:IN_LEVEL]->(l);\n", z.Name, z.IsExit))
	}

	for _, a := range r.State.Animals {
		sb.WriteString(fmt.Sprintf("CREATE (a:Animal {name: '%s', species: '%s', trait: '%s'})-[:IN_LEVEL]->(l);\n",
			a.Name, a.Species, a.Trait))
		sb.WriteString(fmt.Sprintf("MATCH (a:Animal {name: '%s'}), (z:Zone {name: '%s'}) CREATE (a)-[:IN_ZONE]->(z);\n",
			a.Name, a.Zone))
	}

	for _, it := range r.State.Items {
		sb.WriteString(fmt.Sprintf("CREATE (i:Item {name: '%s', unlocks: '%s'})-[:IN_LEVEL]->(l);\n", it.Name, it.Unlocks))
		if it.Zone != "" {
			sb.WriteString(fmt.Sprintf("MATCH (i:Item {name: '%s'}), (z:Zone {name: '%s'}) CREATE (i)-[:IN_ZONE]->(z);\n",
				it.Name, it.Zone))
		}
	}

	for _, c := range r.State.Containers {
		sb.WriteString(fmt.Sprintf("CREATE (c:Container {name: '%s', lockType: '%s', locked: %t})-[:IN_LEVEL]->(l);\n",
			c.Name, c.LockType, c.Locked))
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

		sb.WriteString(fmt.Sprintf(
			"MATCH (from:Zone {name: '%s'}), (to:Zone {name: '%s'}) CREATE (from)-[:CONNECTS_TO {locked: %t, lockType: '%s', trait: '%s'}]->(to);\n",
			conn.From, conn.To, conn.Locked, conn.LockType, conn.Trait,
		))
	}

	return sb.String()
}

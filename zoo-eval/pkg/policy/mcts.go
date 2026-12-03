package policy

import (
	"fmt"
	"math"
	"math/rand"
	"zoo-eval/pkg/game"
)

type MCTSPolicy struct {
	Iterations   int
	RolloutDepth int
	Tactics      *TacticStore
	rng          *rand.Rand
}

func NewMCTSPolicy(iterations, rolloutDepth int, tactics *TacticStore, seed int64) *MCTSPolicy {
	if iterations <= 0 {
		iterations = 100
	}
	if rolloutDepth <= 0 {
		rolloutDepth = 15
	}
	return &MCTSPolicy{
		Iterations:   iterations,
		RolloutDepth: rolloutDepth,
		Tactics:      tactics,
		rng:          rand.New(rand.NewSource(seed)),
	}
}

func (p *MCTSPolicy) Name() string {
	if p.Tactics != nil && len(p.Tactics.Patterns) > 0 {
		return "MCTS+RelateTactics"
	}
	return "MCTS"
}

type mctsNode struct {
	state          *game.State
	parent         *mctsNode
	action         game.Action
	children       []*mctsNode
	visits         int
	totalScore     float64
	untriedActions []game.Action
}

func (p *MCTSPolicy) SelectAction(state *game.State) (game.Action, error) {
	actions := state.GetLegalActions()
	if len(actions) == 0 {
		return game.Action{}, fmt.Errorf("no legal actions")
	}
	if len(actions) == 1 {
		return actions[0], nil
	}

	root := &mctsNode{
		state:          state,
		untriedActions: actions,
		children:       make([]*mctsNode, 0, len(actions)),
	}

	for i := 0; i < p.Iterations; i++ {
		// 1. Selection
		curr := root
		for len(curr.untriedActions) == 0 && len(curr.children) > 0 {
			curr = p.selectChild(curr)
		}

		// 2. Expansion
		if len(curr.untriedActions) > 0 {
			actIdx := p.rng.Intn(len(curr.untriedActions))
			act := curr.untriedActions[actIdx]
			curr.untriedActions = append(curr.untriedActions[:actIdx], curr.untriedActions[actIdx+1:]...)

			childState := curr.state.Clone()
			_ = childState.ApplyAction(act)

			child := &mctsNode{
				state:          childState,
				parent:         curr,
				action:         act,
				untriedActions: childState.GetLegalActions(),
				children:       make([]*mctsNode, 0),
			}
			curr.children = append(curr.children, child)
			curr = child
		}

		// 3. Rollout Simulation
		score := p.rollout(curr.state)

		// 4. Backpropagation
		for curr != nil {
			curr.visits++
			curr.totalScore += score
			curr = curr.parent
		}
	}

	// Choose child with most visits
	var bestChild *mctsNode
	bestVisits := -1
	for _, child := range root.children {
		if child.visits > bestVisits {
			bestVisits = child.visits
			bestChild = child
		}
	}

	if bestChild != nil {
		return bestChild.action, nil
	}

	return actions[p.rng.Intn(len(actions))], nil
}

func (p *MCTSPolicy) selectChild(node *mctsNode) *mctsNode {
	c := 1.414 // Exploration constant
	var best *mctsNode
	bestScore := -1e9

	logN := math.Log(float64(node.visits))

	for _, child := range node.children {
		if child.visits == 0 {
			return child
		}

		exploitation := child.totalScore / float64(child.visits)
		exploration := c * math.Sqrt(logN/float64(child.visits))

		// Tactic prior bonus if tactics available
		priorBonus := 0.0
		if p.Tactics != nil {
			priorBonus = p.Tactics.MatchBonus(node.state, child.action) * 0.05
		}

		score := exploitation + exploration + priorBonus
		if score > bestScore {
			bestScore = score
			best = child
		}
	}

	return best
}

func (p *MCTSPolicy) rollout(start *game.State) float64 {
	sim := start.Clone()

	for step := 0; step < p.RolloutDepth; step++ {
		if sim.IsVictory() {
			// Early win bonus
			return 1.0 + float64(p.RolloutDepth-step)*0.05
		}

		actions := sim.GetLegalActions()
		if len(actions) == 0 {
			return 0.0 // Deadlock
		}

		// Pick action biased by tactics or fast heuristic
		var chosen game.Action
		if p.Tactics != nil && len(p.Tactics.Patterns) > 0 {
			bestScore := -100.0
			for _, act := range actions {
				sc := p.Tactics.MatchBonus(sim, act)
				if act.Verb == game.VerbEscape {
					sc += 50.0
				}
				if sc > bestScore {
					bestScore = sc
					chosen = act
				}
			}
		} else {
			// Fast uniform sample
			chosen = actions[p.rng.Intn(len(actions))]
		}

		_ = sim.ApplyAction(chosen)
	}

	if sim.IsVictory() {
		return 1.0
	}
	return 0.0
}

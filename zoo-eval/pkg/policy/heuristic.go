package policy

import (
	"fmt"
	"math/rand"
	"zoo-eval/pkg/game"
)

type HeuristicPolicy struct {
	tactics *TacticStore
	rng     *rand.Rand
}

func NewHeuristicPolicy(tactics *TacticStore, seed int64) *HeuristicPolicy {
	return &HeuristicPolicy{
		tactics: tactics,
		rng:     rand.New(rand.NewSource(seed)),
	}
}

func (p *HeuristicPolicy) Name() string {
	if p.tactics != nil && len(p.tactics.Patterns) > 0 {
		return "Heuristic+Tactics"
	}
	return "Heuristic"
}

func (p *HeuristicPolicy) SelectAction(state *game.State) (game.Action, error) {
	actions := state.GetLegalActions()
	if len(actions) == 0 {
		return game.Action{}, fmt.Errorf("no legal actions")
	}

	bestScore := -1000.0
	var bestActions []game.Action

	for _, act := range actions {
		score := p.scoreAction(state, act)

		if p.tactics != nil {
			score += p.tactics.MatchBonus(state, act)
		}

		if score > bestScore {
			bestScore = score
			bestActions = []game.Action{act}
		} else if score == bestScore {
			bestActions = append(bestActions, act)
		}
	}

	if len(bestActions) == 1 {
		return bestActions[0], nil
	}

	return bestActions[p.rng.Intn(len(bestActions))], nil
}

func (p *HeuristicPolicy) scoreAction(state *game.State, act game.Action) float64 {
	switch act.Verb {
	case game.VerbEscape:
		return 100.0 // Always escape if possible
	case game.VerbUnlockGate:
		return 80.0 // High priority to unlock doors
	case game.VerbUnlockContainer:
		return 75.0 // Unlock containers to reveal keys
	case game.VerbTake:
		// Extra bonus if this item unlocks something
		if it, ok := state.Items[act.Target]; ok && it.Unlocks != "" {
			return 60.0
		}
		return 40.0
	case game.VerbTrade:
		return 50.0
	case game.VerbTraverse:
		// If target zone is exit, high score
		if z, ok := state.Zones[act.Target]; ok && z.IsExit {
			return 30.0
		}
		// If target zone has items or locked doors or containers
		score := 10.0
		for _, it := range state.Items {
			if it.Zone == act.Target {
				score += 10.0
			}
		}
		for _, c := range state.Containers {
			if c.Zone == act.Target && c.Locked {
				score += 10.0
			}
		}
		// Penalty if re-visiting previous zone immediately
		if len(state.History) > 0 {
			lastAct := state.History[len(state.History)-1]
			if lastAct.Actor == act.Actor && lastAct.Verb == game.VerbTraverse && lastAct.Target == act.Actor {
				score -= 5.0
			}
		}
		return score
	default:
		return 0.0
	}
}

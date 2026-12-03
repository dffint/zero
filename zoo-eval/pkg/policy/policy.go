package policy

import (
	"fmt"
	"math/rand"
	"zoo-eval/pkg/game"
)

type Policy interface {
	Name() string
	SelectAction(state *game.State) (game.Action, error)
}

type RandomPolicy struct {
	rng *rand.Rand
}

func NewRandomPolicy(seed int64) *RandomPolicy {
	return &RandomPolicy{
		rng: rand.New(rand.NewSource(seed)),
	}
}

func (p *RandomPolicy) Name() string {
	return "Random"
}

func (p *RandomPolicy) SelectAction(state *game.State) (game.Action, error) {
	actions := state.GetLegalActions()
	if len(actions) == 0 {
		return game.Action{}, fmt.Errorf("no legal actions available")
	}
	idx := p.rng.Intn(len(actions))
	return actions[idx], nil
}

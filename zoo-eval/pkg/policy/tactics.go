package policy

import (
	"fmt"
	"strings"
	"zoo-eval/pkg/game"
)

type TacticPattern struct {
	ID                 string    `json:"id"`
	Name               string    `json:"name"`
	Verb               game.Verb `json:"verb"`
	PreconditionTrait  string    `json:"preconditionTrait,omitempty"`
	PreconditionTarget string    `json:"preconditionTarget,omitempty"`
	SuccessCount       int       `json:"successCount"`
	Weight             float64   `json:"weight"`
}

type TacticStore struct {
	Patterns []*TacticPattern `json:"patterns"`
}

func NewTacticStore() *TacticStore {
	return &TacticStore{
		Patterns: make([]*TacticPattern, 0),
	}
}

func (s *TacticStore) MatchBonus(state *game.State, act game.Action) float64 {
	bonus := 0.0
	actor, hasActor := state.Animals[act.Actor]

	for _, p := range s.Patterns {
		if p.Verb != act.Verb {
			continue
		}

		if p.PreconditionTrait != "" && hasActor && actor.Trait != p.PreconditionTrait {
			continue
		}

		if p.PreconditionTarget != "" && act.Target != p.PreconditionTarget {
			continue
		}

		bonus += p.Weight
	}

	return bonus
}

func (s *TacticStore) LearnFromTrace(trace []game.Action, won bool) {
	if !won || len(trace) == 0 {
		return
	}

	// Induce tactic patterns from successful action sequences
	for _, act := range trace {
		if act.Verb == game.VerbUnlockContainer || act.Verb == game.VerbUnlockGate || act.Verb == game.VerbTrade {
			// Find existing or create
			found := false
			patternID := fmt.Sprintf("tactic_%s_%s", strings.ToLower(string(act.Verb)), strings.ToLower(act.Target))

			for _, existing := range s.Patterns {
				if existing.ID == patternID {
					existing.SuccessCount++
					existing.Weight += 5.0
					found = true
					break
				}
			}

			if !found {
				p := &TacticPattern{
					ID:           patternID,
					Name:         fmt.Sprintf("Prioritize %s on %s", act.Verb, act.Target),
					Verb:         act.Verb,
					SuccessCount: 1,
					Weight:       15.0,
				}
				s.Patterns = append(s.Patterns, p)
			}
		}
	}
}

func (s *TacticStore) ExportCypher() string {
	var sb strings.Builder
	sb.WriteString("// Learned Tactic Patterns from RSI\n")
	for _, p := range s.Patterns {
		sb.WriteString(fmt.Sprintf(
			"CREATE (:TacticPattern {id: '%s', name: '%s', verb: '%s', weight: %.2f, successes: %d});\n",
			p.ID, p.Name, p.Verb, p.Weight, p.SuccessCount,
		))
	}
	return sb.String()
}

package grader

import (
	"fmt"
	"math"
	"zoo-eval/pkg/game"
)

type LevelGrade struct {
	LevelID            int           `json:"levelId"`
	LevelTitle         string        `json:"levelTitle,omitempty"`
	Solvable           bool          `json:"solvable"`
	ReachableStates    int           `json:"reachableStates"`
	Deadlocks          int           `json:"deadlocks"`
	MinSolutionMoves   int           `json:"minSolutionMoves"`
	MaxBranchingFactor int           `json:"maxBranchingFactor"`
	AvgBranchingFactor float64       `json:"avgBranchingFactor"`
	Chokepoints        int           `json:"chokepoints"`
	DifficultyScore    float64       `json:"difficultyScore"`
	OptimalPath        []game.Action `json:"optimalPath,omitempty"`
}

type Grader struct {
	MaxStates int
}

func NewGrader(maxStates int) *Grader {
	if maxStates <= 0 {
		maxStates = 50000
	}
	return &Grader{MaxStates: maxStates}
}

type bfsNode struct {
	state  *game.State
	depth  int
	parent *bfsNode
	action game.Action
}

func (g *Grader) Grade(initialState *game.State) (*LevelGrade, error) {
	if initialState == nil {
		return nil, fmt.Errorf("initialState cannot be nil")
	}

	grade := &LevelGrade{
		LevelID:  initialState.LevelID,
		Solvable: false,
	}

	// BFS exploration
	visited := make(map[string]bool)
	queue := make([]*bfsNode, 0, 1024)

	root := &bfsNode{
		state: initialState,
		depth: 0,
	}
	visited[initialState.Fingerprint()] = true
	queue = append(queue, root)

	var winNode *bfsNode
	totalBranches := 0
	stateCount := 0

	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]
		stateCount++

		if curr.state.IsVictory() {
			if winNode == nil {
				winNode = curr
				grade.Solvable = true
				grade.MinSolutionMoves = curr.depth
			}
			continue
		}

		actions := curr.state.GetLegalActions()
		branchCount := len(actions)
		totalBranches += branchCount

		if branchCount > grade.MaxBranchingFactor {
			grade.MaxBranchingFactor = branchCount
		}

		if branchCount == 0 {
			grade.Deadlocks++
			continue
		}

		for _, act := range actions {
			childState := curr.state.Clone()
			if err := childState.ApplyAction(act); err != nil {
				continue
			}
			fp := childState.Fingerprint()

			if !visited[fp] {
				visited[fp] = true
				childNode := &bfsNode{
					state:  childState,
					depth:  curr.depth + 1,
					parent: curr,
					action: act,
				}

				if len(visited) < g.MaxStates {
					queue = append(queue, childNode)
				}
			}
		}
	}

	grade.ReachableStates = len(visited)
	if stateCount > 0 {
		grade.AvgBranchingFactor = math.Round((float64(totalBranches)/float64(stateCount))*100.0) / 100.0
	}

	// Reconstruct optimal path
	if winNode != nil {
		path := make([]game.Action, 0, winNode.depth)
		n := winNode
		for n.parent != nil {
			path = append([]game.Action{n.action}, path...)
			n = n.parent
		}
		grade.OptimalPath = path

		// Count chokepoints
		chokepoints := 0
		for _, act := range path {
			if act.Verb == game.VerbUnlockGate || act.Verb == game.VerbUnlockContainer || act.Verb == game.VerbTrade {
				chokepoints++
			}
		}
		grade.Chokepoints = chokepoints
	}

	// Calculate Difficulty Score
	g.calculateDifficultyScore(grade)

	return grade, nil
}

func (g *Grader) calculateDifficultyScore(grade *LevelGrade) {
	if !grade.Solvable {
		grade.DifficultyScore = 10.0
		return
	}

	// S: Search space size (1.0 - 10.0)
	scoreS := 1.0 + 2.0*math.Log10(float64(max(1, grade.ReachableStates)))
	if scoreS > 10.0 {
		scoreS = 10.0
	}
	if scoreS < 1.0 {
		scoreS = 1.0
	}

	// L: Solution moves (1.0 - 10.0)
	scoreL := float64(grade.MinSolutionMoves) / 3.0
	if scoreL > 10.0 {
		scoreL = 10.0
	}
	if scoreL < 1.0 {
		scoreL = 1.0
	}

	// D: Deadlock risk (1.0 - 10.0)
	scoreD := 1.0
	if grade.ReachableStates > 0 && grade.Deadlocks > 0 {
		deadlockRatio := float64(grade.Deadlocks) / float64(grade.ReachableStates)
		scoreD = 1.0 + deadlockRatio*15.0
		if scoreD > 10.0 {
			scoreD = 10.0
		}
	}

	// C: Chokepoints (1.0 - 10.0)
	scoreC := 1.0 + float64(grade.Chokepoints)*1.5
	if scoreC > 10.0 {
		scoreC = 10.0
	}

	raw := 0.35*scoreS + 0.35*scoreL + 0.15*scoreD + 0.15*scoreC
	grade.DifficultyScore = math.Round(raw*10.0) / 10.0
	if grade.DifficultyScore < 1.0 {
		grade.DifficultyScore = 1.0
	}
	if grade.DifficultyScore > 10.0 {
		grade.DifficultyScore = 10.0
	}
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

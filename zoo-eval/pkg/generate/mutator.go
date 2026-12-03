package generate

import (
	"fmt"
	"math/rand"
	"zoo-eval/pkg/game"
)

type Mutator struct {
	rng         *rand.Rand
	WantsChance float64
}

func NewMutator(seed int64, wantsChance float64) *Mutator {
	if wantsChance < 0.0 {
		wantsChance = 0.0
	}
	if wantsChance > 1.0 {
		wantsChance = 1.0
	}
	return &Mutator{
		rng:         rand.New(rand.NewSource(seed)),
		WantsChance: wantsChance,
	}
}

func (m *Mutator) Mutate(state *game.State) (*game.State, error) {
	cp := state.Clone()

	// If squad >= 2 and wantsChance triggers, prioritize barter chain mutation
	if len(cp.Animals) >= 2 && m.WantsChance > 0.0 && m.rng.Float64() <= m.WantsChance {
		needsWant := false
		for _, a := range cp.Animals {
			if a.Wants == "" {
				needsWant = true
				break
			}
		}
		if needsWant {
			m.addBarterChain(cp)
			return cp, nil
		}
	}

	// Choose structural mutation operation
	// 0: Insert intermediate zone
	// 1: Add lock and key
	// 2: Add container with key
	// 3: Insert trait-gated shortcut
	op := m.rng.Intn(4)
	switch op {
	case 0:
		m.insertZone(cp)
	case 1:
		m.addLockAndKey(cp)
	case 2:
		m.addContainer(cp)
	case 3:
		m.insertTraitPassage(cp)
	}

	return cp, nil
}

func (m *Mutator) insertZone(state *game.State) {
	var targetConn *game.Connection
	for _, conn := range state.Connections {
		if !conn.Locked {
			targetConn = conn
			break
		}
	}
	if targetConn == nil {
		return
	}

	newZoneName := fmt.Sprintf("Corridor_%d", len(state.Zones)+1)
	state.AddZone(newZoneName, false)

	// Remove old bidirectional connection
	delete(state.Connections, fmt.Sprintf("%s->%s", targetConn.From, targetConn.To))
	delete(state.Connections, fmt.Sprintf("%s->%s", targetConn.To, targetConn.From))

	// Add through new zone
	state.AddConnection(targetConn.From, newZoneName, false, "", targetConn.Trait)
	state.AddConnection(newZoneName, targetConn.From, false, "", targetConn.Trait)

	state.AddConnection(newZoneName, targetConn.To, false, "", "")
	state.AddConnection(targetConn.To, newZoneName, false, "", "")
}

func (m *Mutator) addLockAndKey(state *game.State) {
	for _, conn := range state.Connections {
		if !conn.Locked {
			lockType := fmt.Sprintf("gate_key_%d", len(state.Items)+1)
			keyName := fmt.Sprintf("Key_%d", len(state.Items)+1)

			conn.Locked = true
			conn.LockType = lockType

			// Also reverse connection
			revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
			if rev, has := state.Connections[revKey]; has {
				rev.Locked = true
				rev.LockType = lockType
			}

			// Place key in 'from' zone
			state.AddItem(keyName, lockType, conn.From)
			return
		}
	}
}

func (m *Mutator) addContainer(state *game.State) {
	var targetZone string
	for z := range state.Zones {
		targetZone = z
		break
	}
	if targetZone == "" {
		return
	}

	contName := fmt.Sprintf("Safe_%d", len(state.Containers)+1)
	lockType := fmt.Sprintf("code_%d", len(state.Containers)+1)

	keyInside := fmt.Sprintf("Key_%d", len(state.Items)+1)
	keyInsideUnlocks := fmt.Sprintf("gate_key_%d", len(state.Items)+1)

	state.AddItem(keyInside, keyInsideUnlocks, "") // Carried by container
	state.AddContainer(contName, lockType, targetZone, true, keyInside)

	// Add key/code for the container in target zone
	state.AddItem("SafeCode", lockType, targetZone)
}

// insertTraitPassage creates a specialized conduit (water conduit, vent, or pipe valve)
// that requires a specific animal trait to traverse or force.
func (m *Mutator) insertTraitPassage(state *game.State) {
	if len(state.Animals) == 0 {
		return
	}

	// Pick an animal with a trait
	var chosenAnimal *game.Animal
	for _, a := range state.Animals {
		if a.Trait != "" {
			chosenAnimal = a
			break
		}
	}
	if chosenAnimal == nil {
		return
	}

	// Find two zones to connect
	var zone1, zone2 string
	for zName := range state.Zones {
		if zone1 == "" {
			zone1 = zName
		} else if zone2 == "" && zName != zone1 {
			zone2 = zName
			break
		}
	}
	if zone1 == "" || zone2 == "" {
		return
	}

	// If heavy trait, can place a heavy_grate or pipe_valve that heavy animals force
	if chosenAnimal.Trait == "heavy" {
		lockType := "pipe_valve"
		state.AddConnection(zone1, zone2, true, lockType, "")
		state.AddConnection(zone2, zone1, true, lockType, "")
		return
	}

	// Climber or Aquatic trait passages
	state.AddConnection(zone1, zone2, false, "", chosenAnimal.Trait)
	state.AddConnection(zone2, zone1, false, "", chosenAnimal.Trait)
}

// addBarterChain creates an atomic trade dependency between two squad members:
// Target Animal is given a craving for their species favorite food (Banana, Peanuts, Fish, Apple),
// and holds a required exit key. The wanted food is placed in Partner Animal's zone.
// Partner Animal brings food to Target Animal, trades food for the exit key, and unlocks the exit.
func (m *Mutator) addBarterChain(state *game.State) {
	if len(state.Animals) < 2 {
		return
	}

	// Find an animal without a craving to be the recipient
	var targetAnimal, partnerAnimal *game.Animal
	for _, a := range state.Animals {
		if a.Wants == "" && targetAnimal == nil {
			targetAnimal = a
		} else if partnerAnimal == nil && a != targetAnimal {
			partnerAnimal = a
		}
	}
	if targetAnimal == nil || partnerAnimal == nil {
		return
	}

	// 1. Determine favorite food for target animal
	foodBase := AnimalFavoriteFood(targetAnimal.Species)
	foodName := foodBase
	count := 1
	for {
		if _, exists := state.Items[foodName]; !exists {
			break
		}
		count++
		foodName = fmt.Sprintf("%s_%d", foodBase, count)
	}

	// 2. Lock a connection leading to the exit
	var chosenConn *game.Connection
	for _, conn := range state.Connections {
		if toZone, ok := state.Zones[conn.To]; ok && toZone.IsExit && !conn.Locked {
			chosenConn = conn
			break
		}
	}
	// Fallback to an unlocked connection that is not directly partner's starting zone
	if chosenConn == nil {
		for _, conn := range state.Connections {
			if !conn.Locked && conn.From != partnerAnimal.Zone && conn.To != partnerAnimal.Zone {
				chosenConn = conn
				break
			}
		}
	}
	if chosenConn == nil {
		return
	}

	lockType := fmt.Sprintf("barter_gate_%d", len(state.Items)+1)
	keyReward := fmt.Sprintf("Key_Barter_%d", len(state.Items)+1)

	chosenConn.Locked = true
	chosenConn.LockType = lockType
	revKey := fmt.Sprintf("%s->%s", chosenConn.To, chosenConn.From)
	if rev, has := state.Connections[revKey]; has {
		rev.Locked = true
		rev.LockType = lockType
	}

	// 3. Place food in partnerAnimal's starting/current zone (or Main Plaza)
	foodZone := partnerAnimal.Zone
	if foodZone == "" {
		foodZone = "Main Plaza"
	}
	state.AddItem(foodName, "", foodZone)

	// 4. Give the reward key to targetAnimal, and set their craving
	state.AddItem(keyReward, lockType, "") // Initially carried, unzoned
	targetAnimal.Inventory = append(targetAnimal.Inventory, keyReward)
	targetAnimal.Wants = foodName
}

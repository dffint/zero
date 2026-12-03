package evolve

import (
	"fmt"
	"math/rand"
	"zoo-eval/pkg/game"
)

type Mutator struct {
	rng *rand.Rand
}

func NewMutator(seed int64) *Mutator {
	return &Mutator{
		rng: rand.New(rand.NewSource(seed)),
	}
}

func (m *Mutator) Mutate(state *game.State) (*game.State, error) {
	cp := state.Clone()

	op := m.rng.Intn(3)
	switch op {
	case 0:
		// Insert intermediate zone along an existing connection
		m.insertZone(cp)
	case 1:
		// Lock an existing open connection and place key in a zone
		m.addLockAndKey(cp)
	case 2:
		// Add locked container holding a key
		m.addContainer(cp)
	}

	return cp, nil
}

func (m *Mutator) insertZone(state *game.State) {
	// Find an unlocked connection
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

	// Remove old connection
	delete(state.Connections, fmt.Sprintf("%s->%s", targetConn.From, targetConn.To))
	delete(state.Connections, fmt.Sprintf("%s->%s", targetConn.To, targetConn.From))

	// Add through new zone
	state.AddConnection(targetConn.From, newZoneName, false, "", targetConn.Trait)
	state.AddConnection(newZoneName, targetConn.From, false, "", targetConn.Trait)

	state.AddConnection(newZoneName, targetConn.To, false, "", "")
	state.AddConnection(targetConn.To, newZoneName, false, "", "")
}

func (m *Mutator) addLockAndKey(state *game.State) {
	// Find unlocked connection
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
	// Pick first zone
	var targetZone string
	for z := range state.Zones {
		targetZone = z
		break
	}
	if targetZone == "" {
		return
	}

	cName := fmt.Sprintf("Safe_%d", len(state.Containers)+1)
	kName := fmt.Sprintf("Key_%d", len(state.Items)+1)
	lockType := fmt.Sprintf("code_%d", len(state.Containers)+1)

	state.AddItem(kName, lockType, "")
	state.AddContainer(cName, "safe_dial", targetZone, true, kName)

	// Ensure there is an animal with lockpick or add keycard
	foundLockpick := false
	for _, a := range state.Animals {
		if a.Trait == "lockpick" {
			foundLockpick = true
			break
		}
	}
	if !foundLockpick {
		state.AddItem("SafeCode", "safe_dial", targetZone)
	}
}

package generate

import (
	"fmt"
	"math/rand"
	"zoo-eval/pkg/game"
)

type Mutator struct {
	rng         *rand.Rand
	WantsChance float64
	Catalog     *Catalog
}

func NewMutator(seed int64, wantsChance float64) *Mutator {
	return NewMutatorWithCatalog(seed, wantsChance, DefaultCatalog())
}

func NewMutatorWithCatalog(seed int64, wantsChance float64, catalog *Catalog) *Mutator {
	if wantsChance < 0.0 {
		wantsChance = 0.0
	}
	if wantsChance > 1.0 {
		wantsChance = 1.0
	}
	if catalog == nil {
		catalog = DefaultCatalog()
	}
	return &Mutator{
		rng:         rand.New(rand.NewSource(seed)),
		WantsChance: wantsChance,
		Catalog:     catalog,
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
			if ApplyBarterTrade(cp, m.Catalog, m.rng) {
				return cp, nil
			}
		}
	}

	// Choose structural mutation operation
	// 0: Insert intermediate zone (from ZoneThemes)
	// 1: Add lock and key (from LOCK_AND_KEY motifs)
	// 2: Add container with key (from CONTAINER motifs)
	// 3: Insert trait-gated shortcut (from SHORTCUT_TRAIT motifs)
	op := m.rng.Intn(4)
	switch op {
	case 0:
		m.insertZone(cp)
	case 1:
		motif := m.Catalog.SampleMotif("LOCK_AND_KEY", m.rng)
		if motif != nil {
			ApplyLockAndKey(cp, motif, m.rng)
		} else {
			m.addLockAndKey(cp)
		}
	case 2:
		motif := m.Catalog.SampleMotif("CONTAINER", m.rng)
		if motif != nil {
			ApplyContainer(cp, motif, m.Catalog, m.rng)
		} else {
			m.addContainer(cp)
		}
	case 3:
		motif := m.Catalog.SampleMotif("SHORTCUT_TRAIT", m.rng)
		if motif != nil {
			ApplyShortcutTrait(cp, motif, m.rng)
		} else {
			m.insertTraitPassage(cp)
		}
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

	// Pick a themed zone name from catalog if possible
	newZoneName := fmt.Sprintf("Corridor_%d", len(state.Zones)+1)
	if m.Catalog != nil && len(m.Catalog.ZoneThemes) > 0 {
		theme := m.Catalog.ZoneThemes[m.rng.Intn(len(m.Catalog.ZoneThemes))]
		candidate := theme.Name
		if _, exists := state.Zones[candidate]; exists || theme.IsExit {
			candidate = fmt.Sprintf("%s_%d", theme.Name, len(state.Zones)+1)
		}
		newZoneName = candidate
	}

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

			revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
			if rev, ok := state.Connections[revKey]; ok {
				rev.Locked = true
				rev.LockType = lockType
			}

			state.AddItem(keyName, lockType, conn.From)
			return
		}
	}
}

func (m *Mutator) addContainer(state *game.State) {
	var targetZone string
	for name := range state.Zones {
		targetZone = name
		break
	}
	if targetZone == "" {
		return
	}

	contName := fmt.Sprintf("Safe_%d", len(state.Containers)+1)
	lockType := fmt.Sprintf("safe_dial_%d", len(state.Containers)+1)
	keyName := fmt.Sprintf("Combination_%d", len(state.Containers)+1)

	state.AddContainer(contName, lockType, targetZone, true)

	keyZone := targetZone
	for name := range state.Zones {
		if name != targetZone {
			keyZone = name
			break
		}
	}

	state.AddItem(keyName, lockType, keyZone)
}

func (m *Mutator) insertTraitPassage(state *game.State) {
	traits := []string{"climber", "aquatic", "heavy", "lockpick", "swimmer"}
	trait := traits[m.rng.Intn(len(traits))]

	var z1, z2 string
	for name := range state.Zones {
		if z1 == "" {
			z1 = name
		} else if z2 == "" && name != z1 {
			z2 = name
			break
		}
	}

	if z1 != "" && z2 != "" {
		state.AddConnection(z1, z2, false, "", trait)
		state.AddConnection(z2, z1, false, "", trait)
	}
}

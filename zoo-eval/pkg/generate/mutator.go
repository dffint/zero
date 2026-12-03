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

	// Choose structural mutation operation across all categories:
	// 0: Insert intermediate zone (from ZoneThemes)
	// 1: Add lock and key (from LOCK_AND_KEY motifs)
	// 2: Add container with key & nested reward (from CONTAINER motifs)
	// 3: Insert trait-gated shortcut (from SHORTCUT_TRAIT motifs)
	// 4: Barter trade craving (from BARTER motifs, if squad >= 2 and animals need cravings)
	candidates := []int{0, 1, 2, 3}

	needsWant := false
	if len(cp.Animals) >= 2 && m.WantsChance > 0.0 {
		for _, a := range cp.Animals {
			if a.Wants == "" {
				needsWant = true
				break
			}
		}
	}

	if needsWant && m.rng.Float64() <= m.WantsChance {
		// Include barter trade as high-priority candidate
		candidates = append(candidates, 4, 4)
	}

	op := candidates[m.rng.Intn(len(candidates))]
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
	case 4:
		ApplyBarterTrade(cp, m.Catalog, m.rng)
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
	var candidates []*game.Connection
	var bridgeCandidates []*game.Connection
	for _, conn := range state.Connections {
		if !conn.Locked {
			if z, ok := state.Zones[conn.From]; ok && z.IsExit {
				continue
			}
			candidates = append(candidates, conn)
			if IsConnectionBridge(state, conn) {
				bridgeCandidates = append(bridgeCandidates, conn)
			}
		}
	}
	if len(candidates) == 0 {
		return
	}

	targetPool := bridgeCandidates
	if len(targetPool) == 0 {
		targetPool = candidates
	}
	conn := targetPool[m.rng.Intn(len(targetPool))]

	lockType := fmt.Sprintf("gate_key_%d", len(state.Items)+1)
	keyName := fmt.Sprintf("Key_%d", len(state.Items)+1)

	conn.Locked = true
	conn.LockType = lockType

	revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
	if rev, ok := state.Connections[revKey]; ok {
		rev.Locked = true
		rev.LockType = lockType
	}

	spawnZone := FindAccessibleSpawnZone(state, lockType, conn.From, conn.To)
	state.AddItem(keyName, lockType, spawnZone)
}

func (m *Mutator) addContainer(state *game.State) {
	var targetZone string
	for name, z := range state.Zones {
		if !z.IsExit {
			targetZone = name
			break
		}
	}
	if targetZone == "" {
		return
	}

	contName := fmt.Sprintf("Safe_%d", len(state.Containers)+1)
	lockType := fmt.Sprintf("safe_dial_%d", len(state.Containers)+1)
	keyName := fmt.Sprintf("Combination_%d", len(state.Containers)+1)

	state.AddContainer(contName, lockType, targetZone, true)
	cont := state.Containers[contName]

	preferredZone := targetZone
	for name, z := range state.Zones {
		if !z.IsExit && name != targetZone {
			preferredZone = name
			break
		}
	}

	keyZone := FindAccessibleSpawnZone(state, lockType, preferredZone, targetZone)
	state.AddItem(keyName, lockType, keyZone)
	nestItemInContainer(state, cont, keyName, m.rng)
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

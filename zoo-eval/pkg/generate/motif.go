package generate

import (
	"fmt"
	"math/rand"
	"zoo-eval/pkg/game"
)

// ApplyShortcutTrait adds a trait-gated corridor using motif parameters
func ApplyShortcutTrait(state *game.State, m *Motif, rng *rand.Rand) bool {
	if len(state.Zones) < 2 {
		return false
	}

	zoneNames := make([]string, 0, len(state.Zones))
	for name := range state.Zones {
		zoneNames = append(zoneNames, name)
	}

	// Try to find two non-adjacent zones
	for attempt := 0; attempt < 10; attempt++ {
		z1 := zoneNames[rng.Intn(len(zoneNames))]
		z2 := zoneNames[rng.Intn(len(zoneNames))]
		if z1 == z2 {
			continue
		}

		key1 := fmt.Sprintf("%s->%s", z1, z2)
		if _, exists := state.Connections[key1]; exists {
			continue
		}

		// Add bidirectional trait-gated connection
		trait := m.Trait
		if trait == "" {
			trait = "climber"
		}
		state.AddConnection(z1, z2, false, "", trait)
		state.AddConnection(z2, z1, false, "", trait)
		return true
	}

	return false
}

// ApplyLockAndKey intercepts an unlocked connection with a themed lock and places the key
func ApplyLockAndKey(state *game.State, m *Motif, rng *rand.Rand) bool {
	var candidates []*game.Connection
	for _, conn := range state.Connections {
		if !conn.Locked {
			candidates = append(candidates, conn)
		}
	}
	if len(candidates) == 0 {
		return false
	}

	conn := candidates[rng.Intn(len(candidates))]
	lockType := m.LockType
	if lockType == "" {
		lockType = fmt.Sprintf("lock_%d", len(state.Items)+1)
	}
	keyName := fmt.Sprintf("%s Key", lockType)

	conn.Locked = true
	conn.LockType = lockType

	// Also lock reverse connection if it exists
	revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
	if rev, ok := state.Connections[revKey]; ok {
		rev.Locked = true
		rev.LockType = lockType
	}

	// Place key in an upstream or from-zone
	state.AddItem(keyName, lockType, conn.From)
	return true
}

// ApplyContainer inserts a themed container holding a key or reward
func ApplyContainer(state *game.State, m *Motif, catalog *Catalog, rng *rand.Rand) bool {
	if len(state.Zones) == 0 {
		return false
	}

	zoneNames := make([]string, 0, len(state.Zones))
	for name := range state.Zones {
		zoneNames = append(zoneNames, name)
	}
	targetZone := zoneNames[rng.Intn(len(zoneNames))]

	contBaseName := m.ContainerType
	if contBaseName == "" {
		contBaseName = "Crate"
	}
	contName := fmt.Sprintf("%s_%d", contBaseName, len(state.Containers)+1)

	lockType := m.LockType
	if lockType == "" {
		lockType = "padlock"
	}

	// Lookup container archetype for key name
	keyName := fmt.Sprintf("%s Key", contBaseName)
	if catalog != nil {
		if arch := catalog.FindContainerByName(contBaseName); arch != nil {
			if arch.KeyName != "" {
				keyName = arch.KeyName
			}
		}
	}

	state.AddContainer(contName, lockType, targetZone, true)

	// Place key in another zone
	otherZone := targetZone
	for _, z := range zoneNames {
		if z != targetZone {
			otherZone = z
			break
		}
	}
	state.AddItem(keyName, lockType, otherZone)
	return true
}

// ApplyBarterTrade assigns an unmet craving to an animal in exchange for a gate key
func ApplyBarterTrade(state *game.State, catalog *Catalog, rng *rand.Rand) bool {
	if len(state.Animals) < 2 {
		return false
	}

	var candidateAnimals []*game.Animal
	for _, a := range state.Animals {
		if a.Wants == "" {
			candidateAnimals = append(candidateAnimals, a)
		}
	}
	if len(candidateAnimals) == 0 {
		return false
	}

	targetAnimal := candidateAnimals[rng.Intn(len(candidateAnimals))]

	// Lookup favorite food from catalog
	foodName := "Peanuts"
	if catalog != nil {
		if arch := catalog.FindAnimalBySpecies(targetAnimal.Species); arch != nil {
			foodName = arch.FavoriteFood
		}
	}

	targetAnimal.Wants = foodName

	// Create and give exit key to target animal
	exitKeyName := fmt.Sprintf("Key_Barter_%d", len(state.Items)+1)
	lockType := fmt.Sprintf("barter_gate_%d", len(state.Items)+1)
	state.AddItem(exitKeyName, lockType, "")
	targetAnimal.Inventory = append(targetAnimal.Inventory, exitKeyName)

	// Lock the exit connection with this key
	var exitConn *game.Connection
	for _, conn := range state.Connections {
		if z, ok := state.Zones[conn.To]; ok && z.IsExit && !conn.Locked {
			exitConn = conn
			break
		}
	}
	if exitConn == nil {
		for _, conn := range state.Connections {
			if !conn.Locked {
				exitConn = conn
				break
			}
		}
	}
	if exitConn != nil {
		exitConn.Locked = true
		exitConn.LockType = lockType
	}

	// Place the food in a zone occupied by or accessible to a partner animal
	var partnerAnimal *game.Animal
	for _, a := range state.Animals {
		if a.Name != targetAnimal.Name {
			partnerAnimal = a
			break
		}
	}

	foodZone := partnerAnimal.Zone
	state.AddItem(foodName, "", foodZone)
	return true
}

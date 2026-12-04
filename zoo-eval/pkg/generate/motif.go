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
	var bridgeCandidates []*game.Connection
	for _, conn := range state.Connections {
		if !conn.Locked {
			if z, ok := state.Zones[conn.From]; ok && !z.IsExit {
				candidates = append(candidates, conn)
				if IsConnectionBridge(state, conn) {
					bridgeCandidates = append(bridgeCandidates, conn)
				}
			}
		}
	}
	if len(candidates) == 0 {
		return false
	}

	targetPool := bridgeCandidates
	if len(targetPool) == 0 {
		targetPool = candidates
	}
	conn := targetPool[rng.Intn(len(targetPool))]

	lockType := m.LockType
	if lockType == "" {
		lockType = fmt.Sprintf("lock_%d", len(state.Items)+1)
	} else if isLockTypeUsed(state, lockType) {
		lockType = fmt.Sprintf("%s_%d", m.LockType, len(state.Connections)+1)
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

	// Place key in an accessible upstream zone
	spawnZone := FindAccessibleSpawnZone(state, lockType, conn.From, conn.To)
	state.AddItem(keyName, lockType, spawnZone)
	return true
}

// ApplyContainer inserts a themed container holding a key or reward
func ApplyContainer(state *game.State, m *Motif, catalog *Catalog, rng *rand.Rand) bool {
	zoneNames := make([]string, 0, len(state.Zones))
	for name, z := range state.Zones {
		if !z.IsExit {
			zoneNames = append(zoneNames, name)
		}
	}
	if len(zoneNames) == 0 {
		return false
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
	if isLockTypeUsed(state, lockType) {
		lockType = fmt.Sprintf("%s_%d", lockType, len(state.Containers)+1)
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
	cont := state.Containers[contName]

	// Place key in an accessible zone
	otherZone := targetZone
	for _, z := range zoneNames {
		if z != targetZone {
			otherZone = z
			break
		}
	}
	spawnZone := FindAccessibleSpawnZone(state, lockType, otherZone, targetZone)
	state.AddItem(keyName, lockType, spawnZone)

	// Nest a meaningful item inside container (craved food, existing key, or new gate key)
	nestItemInContainer(state, cont, keyName, rng)
	return true
}

// nestItemInContainer ensures every container carries a meaningful progression reward
func nestItemInContainer(state *game.State, cont *game.Container, containerKeyName string, rng *rand.Rand) {
	// 1. Try to find loose food on the floor to cache inside container
	var looseFoods []*game.Item
	for _, it := range state.Items {
		if it.Name != containerKeyName && it.Zone != "" && (it.Unlocks == "" || it.Unlocks == "none") {
			looseFoods = append(looseFoods, it)
		}
	}
	if len(looseFoods) > 0 {
		food := looseFoods[rng.Intn(len(looseFoods))]
		cont.Carries = append(cont.Carries, food.Name)
		food.Zone = "" // moved from floor into container
		return
	}

	// 2. Try to nest an existing loose gate/exit key inside container
	var looseKeys []*game.Item
	reachableWithoutContLock := GetReachableZonesWithoutLock(state, cont.LockType)
	for _, it := range state.Items {
		// Key must not unlock this container (anti-reflexive / no self-nesting tautology)
		if it.Name == containerKeyName || it.Zone == "" || it.Unlocks == "" || it.Unlocks == cont.LockType {
			continue
		}
		// The container's zone must be reachable by operatives without needing it.Unlocks (prevents circular deadlock)
		reachableWithoutKeyLock := GetReachableZonesWithoutLock(state, it.Unlocks)
		if !reachableWithoutKeyLock[cont.Zone] {
			continue
		}
		// The key's current zone must also be reachable without container's lock
		if !reachableWithoutContLock[it.Zone] {
			continue
		}
		looseKeys = append(looseKeys, it)
	}
	if len(looseKeys) > 0 {
		key := looseKeys[rng.Intn(len(looseKeys))]
		cont.Carries = append(cont.Carries, key.Name)
		key.Zone = "" // moved from floor into container
		return
	}

	// 3. Intercept an unlocked connection: lock it and put its new key inside container
	var candidateConns []*game.Connection
	for _, conn := range state.Connections {
		if !conn.Locked {
			// Don't lock a connection if doing so prevents operatives from reaching the container
			if canOperativesReachZoneWithoutConn(state, cont.Zone, conn) {
				candidateConns = append(candidateConns, conn)
			}
		}
	}
	if len(candidateConns) > 0 {
		conn := candidateConns[rng.Intn(len(candidateConns))]
		gateLockType := fmt.Sprintf("gate_cache_%d", len(state.Items)+1)
		gateKeyName := fmt.Sprintf("Gate Key %d", len(state.Items)+1)

		conn.Locked = true
		conn.LockType = gateLockType

		revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
		if rev, ok := state.Connections[revKey]; ok {
			rev.Locked = true
			rev.LockType = gateLockType
		}

		state.AddItem(gateKeyName, gateLockType, "")
		cont.Carries = append(cont.Carries, gateKeyName)
		return
	}

	// 4. Fallback: bonus food
	bonusFood := fmt.Sprintf("Bonus Snack %d", len(state.Items)+1)
	state.AddItem(bonusFood, "", "")
	cont.Carries = append(cont.Carries, bonusFood)
}

func isLockTypeUsed(state *game.State, lockType string) bool {
	if lockType == "" {
		return false
	}
	for _, conn := range state.Connections {
		if conn.Locked && conn.LockType == lockType {
			return true
		}
	}
	for _, c := range state.Containers {
		if c.Locked && c.LockType == lockType {
			return true
		}
	}
	return false
}

// canOperativesReachZoneWithoutConn checks if at least one operative can reach targetZone
// without traversing conn (or its reverse) and without traversing locked connections.
func canOperativesReachZoneWithoutConn(state *game.State, targetZone string, connToIgnore *game.Connection) bool {
	if targetZone == "" {
		return false
	}
	for _, a := range state.Animals {
		if a.Zone == "" {
			continue
		}
		if a.Zone == targetZone {
			return true
		}

		queue := []string{a.Zone}
		visited := make(map[string]bool)
		visited[a.Zone] = true

		for len(queue) > 0 {
			curr := queue[0]
			queue = queue[1:]

			if curr == targetZone {
				return true
			}

			for _, conn := range state.Connections {
				if conn.From != curr || conn.Locked {
					continue
				}
				if connToIgnore != nil {
					if (conn.From == connToIgnore.From && conn.To == connToIgnore.To) ||
						(conn.From == connToIgnore.To && conn.To == connToIgnore.From) {
						continue
					}
				}
				if conn.Trait != "" && conn.Trait != a.Trait {
					continue
				}

				if !visited[conn.To] {
					visited[conn.To] = true
					queue = append(queue, conn.To)
				}
			}
		}
	}
	return false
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

		// Synchronize reverse edge if bidirectional
		revKey := fmt.Sprintf("%s->%s", exitConn.To, exitConn.From)
		if rev, ok := state.Connections[revKey]; ok {
			rev.Locked = true
			rev.LockType = lockType
		}
	} else {
		// If no unlocked connection exists, bind this key to a cache container
		cacheName := fmt.Sprintf("Barter_Cache_%d", len(state.Containers)+1)
		state.AddContainer(cacheName, lockType, targetAnimal.Zone, true)
		cont := state.Containers[cacheName]
		cont.Carries = append(cont.Carries, "Master Keycard")
		state.AddItem("Master Keycard", "exit_gate", "")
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

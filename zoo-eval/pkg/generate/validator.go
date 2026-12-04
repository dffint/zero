package generate

import (
	"fmt"
	"strings"
	"zoo-eval/pkg/game"
)

// ValidateInvariants checks if a game state satisfies puzzle invariants.
// Returns a list of human-readable violation descriptions.
func ValidateInvariants(state *game.State) []string {
	var violations []string

	// 1. Check Key/Lock Parity (No orphan functional keys)
	for _, it := range state.Items {
		if it.Unlocks != "" && it.Unlocks != "none" {
			hasMatchingLock := false
			for _, conn := range state.Connections {
				if conn.Locked && conn.LockType == it.Unlocks {
					hasMatchingLock = true
					break
				}
			}
			if !hasMatchingLock {
				for _, c := range state.Containers {
					if c.Locked && c.LockType == it.Unlocks {
						hasMatchingLock = true
						break
					}
				}
			}
			if !hasMatchingLock {
				violations = append(violations, fmt.Sprintf("orphan key '%s' unlocks '%s' which has no active lock", it.Name, it.Unlocks))
			}
		}
	}

	// 2. Check Lock Solvability
	for _, conn := range state.Connections {
		if conn.Locked {
			if !isConnectionLockSolvable(state, conn.LockType) {
				violations = append(violations, fmt.Sprintf("gate from %s to %s has unsolvable lock '%s'", conn.From, conn.To, conn.LockType))
			}
		}
	}
	for _, c := range state.Containers {
		if c.Locked {
			if !isContainerLockSolvable(state, c.LockType) {
				violations = append(violations, fmt.Sprintf("container %s has unsolvable lock '%s'", c.Name, c.LockType))
			}
		}
	}

	// 3. Check Container Content (Containers must never be empty)
	for _, c := range state.Containers {
		if len(c.Carries) == 0 {
			violations = append(violations, fmt.Sprintf("container %s is empty", c.Name))
		}
	}

	// 4. Check Key Accessibility (Keys must never be locked inside a room without an operative inside)
	for _, it := range state.Items {
		if it.Unlocks != "" && it.Unlocks != "none" {
			keyZone := GetItemZone(state, it.Name)
			if keyZone == "" {
				continue
			}
			reachable := GetReachableZonesWithoutLock(state, it.Unlocks)
			if !reachable[keyZone] {
				// Check if any animal starts trapped inside the same chamber component
				if !HasOperativeInChamber(state, keyZone, it.Unlocks) {
					violations = append(violations, fmt.Sprintf("key '%s' for lock '%s' is locked inside room '%s' with no animal inside with it", it.Name, it.Unlocks, keyZone))
				}
			}
		}
	}

	// 5. Check No Self-Nesting Keys (Container must never carry a key to its own lockType)
	for _, c := range state.Containers {
		if c.Locked && c.LockType != "" {
			for _, carriedName := range c.Carries {
				if it, ok := state.Items[carriedName]; ok {
					if it.Unlocks == c.LockType {
						violations = append(violations, fmt.Sprintf("container '%s' with lockType '%s' carries key '%s' that unlocks its own lockType", c.Name, c.LockType, it.Name))
					}
				}
			}
		}
	}

	// 6. Check Lock Dependency Acyclicity (Lock-Key DAG Verification)
	cycles := FindLockDependencyCycles(state)
	for _, cycle := range cycles {
		violations = append(violations, fmt.Sprintf("circular lock dependency cycle detected: %s", cycle))
	}

	// 7. Check No Redundant Keys (No excess duplicate keys for the same lock)
	keyCounts := make(map[string]int)
	for _, it := range state.Items {
		if it.Unlocks != "" && it.Unlocks != "none" {
			keyCounts[it.Unlocks]++
		}
	}
	lockCounts := make(map[string]int)
	for _, conn := range state.Connections {
		if conn.Locked && conn.LockType != "" {
			lockCounts[conn.LockType]++
		}
	}
	for _, c := range state.Containers {
		if c.Locked && c.LockType != "" {
			lockCounts[c.LockType]++
		}
	}
	for lockType, kCount := range keyCounts {
		lCount := lockCounts[lockType]
		if lCount > 0 && kCount > lCount {
			violations = append(violations, fmt.Sprintf("redundant keys detected for lock '%s': %d keys exist for %d locks", lockType, kCount, lCount))
		}
	}

	// 8. Check Craving & Barter Solvability (No self-craving tautologies or universal paralysis)
	hasUnblockedAnimal := false
	hasCravings := false
	for _, a := range state.Animals {
		if !a.Escaped {
			if a.Wants != "" {
				hasCravings = true
				if state.IsCarrying(a.Name, a.Wants) {
					violations = append(violations, fmt.Sprintf("animal '%s' already carries the item it craves ('%s')", a.Name, a.Wants))
				}
			} else {
				hasUnblockedAnimal = true
			}
		}
	}
	if hasCravings && !hasUnblockedAnimal {
		violations = append(violations, "universal craving paralysis: all animals have unmet cravings, preventing any initial movement or trade")
	}

	return violations
}

// isLockSolvable returns true if a lock has a matching key item in world or an animal trait bypass
func isLockSolvable(state *game.State, lockType string) bool {
	return isConnectionLockSolvable(state, lockType) || isContainerLockSolvable(state, lockType)
}

func isConnectionLockSolvable(state *game.State, lockType string) bool {
	if lockType == "" {
		return true
	}
	for _, it := range state.Items {
		if it.Unlocks == lockType {
			return true
		}
	}
	for _, a := range state.Animals {
		if a.Trait == "lockpick" && (lockType == "padlock" || lockType == "cage_lock") {
			return true
		}
		if a.Trait == "heavy" && (lockType == "pipe_valve" || lockType == "heavy_grate") {
			return true
		}
	}
	return false
}

func isContainerLockSolvable(state *game.State, lockType string) bool {
	if lockType == "" {
		return true
	}
	for _, it := range state.Items {
		if it.Unlocks == lockType {
			return true
		}
	}
	for _, a := range state.Animals {
		if a.Trait == "lockpick" && (lockType == "safe_dial" || lockType == "padlock" || lockType == "cage_lock") {
			return true
		}
		if a.Trait == "heavy" && (lockType == "pipe_valve" || lockType == "heavy_grate") {
			return true
		}
	}
	return false
}

// RepairInvariants ensures all invariants hold by repairing or pruning violations
func RepairInvariants(state *game.State) {
	// 1. Repair Container Content: Ensure no empty containers
	for _, c := range state.Containers {
		if len(c.Carries) == 0 {
			rewardName := fmt.Sprintf("Snack_%s", c.Name)
			state.AddItem(rewardName, "", "")
			c.Carries = append(c.Carries, rewardName)
		}
	}

	// 2. Repair Orphan Keys: Bind to an unlocked connection or clear functional tag
	activeLocks := make(map[string]bool)
	for _, conn := range state.Connections {
		if conn.Locked && conn.LockType != "" {
			activeLocks[conn.LockType] = true
		}
	}
	for _, c := range state.Containers {
		if c.Locked && c.LockType != "" {
			activeLocks[c.LockType] = true
		}
	}

	for _, it := range state.Items {
		if it.Unlocks != "" && it.Unlocks != "none" && !activeLocks[it.Unlocks] {
			// Find an unlocked connection to bind this key to
			bound := false
			for _, conn := range state.Connections {
				if !conn.Locked {
					conn.Locked = true
					conn.LockType = it.Unlocks
					revKey := fmt.Sprintf("%s->%s", conn.To, conn.From)
					if rev, ok := state.Connections[revKey]; ok {
						rev.Locked = true
						rev.LockType = it.Unlocks
					}
					activeLocks[it.Unlocks] = true
					bound = true
					break
				}
			}
			if !bound {
				// Clear unlock tag so it becomes an ordinary cargo/narrative item
				it.Unlocks = ""
			}
		}
	}

	// 3. Repair Unsolvable Locks: If a lock has no key and no trait bypass, spawn a key
	for _, conn := range state.Connections {
		if conn.Locked && !isLockSolvable(state, conn.LockType) {
			keyName := fmt.Sprintf("Key_%s", conn.LockType)
			spawnZone := FindAccessibleSpawnZone(state, conn.LockType, conn.From, conn.To)
			state.AddItem(keyName, conn.LockType, spawnZone)
		}
	}
	for _, c := range state.Containers {
		if c.Locked && !isLockSolvable(state, c.LockType) {
			keyName := fmt.Sprintf("Key_%s", c.LockType)
			spawnZone := FindAccessibleSpawnZone(state, c.LockType, c.Zone)
			state.AddItem(keyName, c.LockType, spawnZone)
		}
	}

	// 4. Repair Inaccessible Keys: If a key is locked in a room without an operative, move it
	for _, it := range state.Items {
		if it.Unlocks != "" && it.Unlocks != "none" {
			keyZone := GetItemZone(state, it.Name)
			if keyZone == "" {
				continue
			}
			reachable := GetReachableZonesWithoutLock(state, it.Unlocks)
			if !reachable[keyZone] && !HasOperativeInChamber(state, keyZone, it.Unlocks) {
				newZone := FindAccessibleSpawnZone(state, it.Unlocks)
				if newZone != "" {
					it.Zone = newZone
					for _, c := range state.Containers {
						filtered := c.Carries[:0]
						for _, carried := range c.Carries {
							if carried != it.Name {
								filtered = append(filtered, carried)
							}
						}
						c.Carries = filtered
					}
				}
			}
		}
	}

	// 5. Repair Self-Nesting Keys: Container holding key to its own lockType
	for _, c := range state.Containers {
		if c.Locked && c.LockType != "" {
			var newCarries []string
			for _, carriedName := range c.Carries {
				it, ok := state.Items[carriedName]
				if ok && it.Unlocks == c.LockType {
					// Check if there is another key for this lockType in world
					otherKeyExists := false
					for _, otherIt := range state.Items {
						if otherIt.Name != it.Name && otherIt.Unlocks == c.LockType {
							otherKeyExists = true
							break
						}
					}
					if otherKeyExists {
						// Redundant self-nesting key: clear unlock tag so it becomes cargo
						it.Unlocks = ""
						it.Zone = c.Zone
					} else {
						// Unique key: move it to an accessible zone outside the container
						spawnZone := FindAccessibleSpawnZone(state, c.LockType, c.Zone)
						if spawnZone != "" {
							it.Zone = spawnZone
						} else {
							it.Zone = c.Zone
							it.Unlocks = ""
						}
					}
				} else {
					newCarries = append(newCarries, carriedName)
				}
			}
			c.Carries = newCarries
			if len(c.Carries) == 0 {
				rewardName := fmt.Sprintf("Snack_%s", c.Name)
				state.AddItem(rewardName, "", "")
				c.Carries = append(c.Carries, rewardName)
			}
		}
	}

	// 6. Repair Redundant Keys: Clear unlock tag on excess duplicate keys
	keyCounts := make(map[string]int)
	for _, it := range state.Items {
		if it.Unlocks != "" && it.Unlocks != "none" {
			keyCounts[it.Unlocks]++
		}
	}
	lockCounts := make(map[string]int)
	for _, conn := range state.Connections {
		if conn.Locked && conn.LockType != "" {
			lockCounts[conn.LockType]++
		}
	}
	for _, c := range state.Containers {
		if c.Locked && c.LockType != "" {
			lockCounts[c.LockType]++
		}
	}
	for lockType, kCount := range keyCounts {
		lCount := lockCounts[lockType]
		if lCount > 0 && kCount > lCount {
			excess := kCount - lCount
			for _, it := range state.Items {
				if it.Unlocks == lockType && excess > 0 {
					it.Unlocks = "" // Clear functional unlock tag
					excess--
				}
			}
		}
	}

	// 7. Repair Dependency Cycles: Relocate trapped keys to accessible spawn zones
	cycles := FindLockDependencyCycles(state)
	for _, cycleDesc := range cycles {
		parts := strings.Split(cycleDesc, " -> ")
		if len(parts) >= 2 {
			cycleLock := parts[0]
			for _, it := range state.Items {
				if it.Unlocks == cycleLock {
					newZone := FindAccessibleSpawnZone(state, it.Unlocks)
					if newZone != "" {
						it.Zone = newZone
						for _, c := range state.Containers {
							filtered := c.Carries[:0]
							for _, carried := range c.Carries {
								if carried != it.Name {
									filtered = append(filtered, carried)
								}
							}
							c.Carries = filtered
						}
					}
					break
				}
			}
		}
	}
}

// FindLockDependencyCycles detects any circular dependency chains between locks.
// Returns a slice of cycle descriptions, or empty if the dependency graph is a DAG.
func FindLockDependencyCycles(state *game.State) []string {
	activeLocks := make(map[string]bool)
	for _, conn := range state.Connections {
		if conn.Locked && conn.LockType != "" {
			activeLocks[conn.LockType] = true
		}
	}
	for _, c := range state.Containers {
		if c.Locked && c.LockType != "" {
			activeLocks[c.LockType] = true
		}
	}

	adj := make(map[string]map[string]bool)
	for l := range activeLocks {
		adj[l] = make(map[string]bool)
	}

	for _, it := range state.Items {
		if it.Unlocks == "" || it.Unlocks == "none" || !activeLocks[it.Unlocks] {
			continue
		}
		depLock := it.Unlocks

		// Check if it is inside a container
		for _, c := range state.Containers {
			if c.Locked && c.LockType != "" {
				for _, carried := range c.Carries {
					if carried == it.Name {
						adj[c.LockType][depLock] = true
					}
				}
			}
		}

		// Check if it is in a zone guarded by gate locks
		keyZone := GetItemZone(state, it.Name)
		if keyZone != "" {
			for guardLock := range activeLocks {
				if guardLock == depLock {
					continue
				}
				reachable := GetReachableZonesWithoutLock(state, guardLock)
				if !reachable[keyZone] && !HasOperativeInChamber(state, keyZone, guardLock) {
					adj[guardLock][depLock] = true
				}
			}
		}
	}

	visited := make(map[string]int) // 0: unvisited, 1: visiting (stack), 2: visited
	var cycles []string

	var dfs func(curr string, path []string)
	dfs = func(curr string, path []string) {
		visited[curr] = 1
		path = append(path, curr)

		for next := range adj[curr] {
			if visited[next] == 1 {
				cycleStart := -1
				for i, node := range path {
					if node == next {
						cycleStart = i
						break
					}
				}
				if cycleStart >= 0 {
					cycleNodes := append([]string{}, path[cycleStart:]...)
					cycleNodes = append(cycleNodes, next)
					cycles = append(cycles, strings.Join(cycleNodes, " -> "))
				}
			} else if visited[next] == 0 {
				dfs(next, path)
			}
		}

		visited[curr] = 2
	}

	for l := range activeLocks {
		if visited[l] == 0 {
			dfs(l, nil)
		}
	}

	return cycles
}

// GetItemZone returns the zone where an item is currently located (floor, container, or carrier)
func GetItemZone(state *game.State, itemName string) string {
	it, ok := state.Items[itemName]
	if !ok {
		return ""
	}
	if it.Zone != "" {
		return it.Zone
	}
	for _, c := range state.Containers {
		for _, carried := range c.Carries {
			if carried == itemName {
				return c.Zone
			}
		}
	}
	for _, a := range state.Animals {
		for _, carried := range a.Inventory {
			if carried == itemName {
				return a.Zone
			}
		}
	}
	return ""
}

// GetReachableZonesWithoutLock computes all zones reachable by any animal operative
// without traversing barriers locked with lockType.
func GetReachableZonesWithoutLock(state *game.State, lockType string) map[string]bool {
	reachable := make(map[string]bool)

	for _, a := range state.Animals {
		if a.Zone == "" {
			continue
		}
		queue := []string{a.Zone}
		visited := make(map[string]bool)
		visited[a.Zone] = true
		reachable[a.Zone] = true

		for len(queue) > 0 {
			curr := queue[0]
			queue = queue[1:]

			for _, conn := range state.Connections {
				if conn.From != curr {
					continue
				}
				if conn.Locked && conn.LockType == lockType {
					continue
				}
				if conn.Locked {
					canBypass := false
					if a.Trait == "lockpick" && (conn.LockType == "padlock" || conn.LockType == "cage_lock") {
						canBypass = true
					} else if a.Trait == "heavy" && (conn.LockType == "pipe_valve" || conn.LockType == "heavy_grate") {
						canBypass = true
					} else {
						for _, itName := range a.Inventory {
							if item, has := state.Items[itName]; has && item.Unlocks == conn.LockType {
								canBypass = true
								break
							}
						}
					}
					if !canBypass {
						continue
					}
				}
				if conn.Trait != "" && conn.Trait != a.Trait {
					continue
				}

				if !visited[conn.To] {
					visited[conn.To] = true
					reachable[conn.To] = true
					queue = append(queue, conn.To)
				}
			}
		}
	}

	return reachable
}

// HasOperativeInChamber checks if any animal starts in the same connected subgraph as chamberZone
// without traversing barriers locked with lockType.
func HasOperativeInChamber(state *game.State, chamberZone string, lockType string) bool {
	if chamberZone == "" {
		return false
	}
	for _, a := range state.Animals {
		if a.Zone == chamberZone {
			return true
		}
	}

	queue := []string{chamberZone}
	visited := make(map[string]bool)
	visited[chamberZone] = true

	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]

		for _, a := range state.Animals {
			if a.Zone == curr {
				return true
			}
		}

		for _, conn := range state.Connections {
			var neighbor string
			if conn.From == curr {
				neighbor = conn.To
			} else if conn.To == curr {
				neighbor = conn.From
			} else {
				continue
			}

			if conn.Locked && conn.LockType == lockType {
				continue
			}

			if !visited[neighbor] {
				visited[neighbor] = true
				queue = append(queue, neighbor)
			}
		}
	}
	return false
}

// FindAccessibleSpawnZone selects an operative-accessible zone for key placement
func FindAccessibleSpawnZone(state *game.State, lockType string, preferred ...string) string {
	reachable := GetReachableZonesWithoutLock(state, lockType)

	for _, pref := range preferred {
		if pref == "" {
			continue
		}
		if z, ok := state.Zones[pref]; ok && !z.IsExit && reachable[pref] {
			return pref
		}
	}

	for _, a := range state.Animals {
		if a.Zone != "" {
			if z, ok := state.Zones[a.Zone]; ok && !z.IsExit && reachable[a.Zone] {
				return a.Zone
			}
		}
	}

	for name := range reachable {
		if z, ok := state.Zones[name]; ok && !z.IsExit {
			return name
		}
	}

	for name, z := range state.Zones {
		if !z.IsExit {
			return name
		}
	}
	return ""
}

// IsConnectionBridge returns true if removing conn and its reverse disconnects conn.From and conn.To
// through currently unlocked connections.
func IsConnectionBridge(state *game.State, conn *game.Connection) bool {
	if conn == nil {
		return false
	}
	queue := []string{conn.From}
	visited := make(map[string]bool)
	visited[conn.From] = true

	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]

		if curr == conn.To {
			return false
		}

		for _, other := range state.Connections {
			if other.From != curr || other.Locked {
				continue
			}
			if (other.From == conn.From && other.To == conn.To) ||
				(other.From == conn.To && other.To == conn.From) {
				continue
			}

			if !visited[other.To] {
				visited[other.To] = true
				queue = append(queue, other.To)
			}
		}
	}

	return true
}

package game

import (
	"fmt"
	"sort"
	"strings"
)

type Verb string

const (
	VerbTraverse        Verb = "TRAVERSE"
	VerbTake            Verb = "TAKE"
	VerbUnlockGate      Verb = "UNLOCK_GATE"
	VerbUnlockContainer Verb = "UNLOCK_CONTAINER"
	VerbTrade           Verb = "TRADE"
	VerbEscape          Verb = "ESCAPE"
	VerbWait            Verb = "WAIT"
)

type Action struct {
	Actor  string `json:"actor"`
	Verb   Verb   `json:"verb"`
	Target string `json:"target"`
	Item   string `json:"item,omitempty"`
	Reward string `json:"reward,omitempty"`
}

func (a Action) String() string {
	if a.Reward != "" {
		return fmt.Sprintf("[%s] %s -> %s (%s for %s)", a.Verb, a.Actor, a.Target, a.Item, a.Reward)
	}
	if a.Item != "" {
		return fmt.Sprintf("[%s] %s -> %s with %s", a.Verb, a.Actor, a.Target, a.Item)
	}
	return fmt.Sprintf("[%s] %s -> %s", a.Verb, a.Actor, a.Target)
}

type Animal struct {
	Name      string   `json:"name"`
	Species   string   `json:"species"`
	Trait     string   `json:"trait"`
	Zone      string   `json:"zone"`
	Inventory []string `json:"inventory"`
	Wants     string   `json:"wants,omitempty"`
	Escaped   bool     `json:"escaped"`
}

type Zone struct {
	Name   string `json:"name"`
	IsExit bool   `json:"is_exit"`
}

type Item struct {
	Name    string `json:"name"`
	Unlocks string `json:"unlocks"`
	Zone    string `json:"zone"` // empty if carried
}

type Container struct {
	Name     string   `json:"name"`
	Emoji    string   `json:"emoji"`
	LockType string   `json:"lock_type"`
	Locked   bool     `json:"locked"`
	Zone     string   `json:"zone"`
	Carries  []string `json:"carries"`
}

type Connection struct {
	From     string `json:"from"`
	To       string `json:"to"`
	Locked   bool   `json:"locked"`
	LockType string `json:"lock_type"`
	Trait    string `json:"trait"`
	OneWay   bool   `json:"one_way"`
}

type State struct {
	LevelID     int                    `json:"level_id"`
	LevelTitle  string                 `json:"level_title"`
	ParMoves    int                    `json:"par_moves"`
	Animals     map[string]*Animal     `json:"animals"`
	Zones       map[string]*Zone       `json:"zones"`
	Items       map[string]*Item       `json:"items"`
	Containers  map[string]*Container  `json:"containers"`
	Connections map[string]*Connection `json:"connections"` // key: "from->to"
	MoveCount   int                    `json:"move_count"`
	History     []Action               `json:"history"`
}

func NewState(id int, title string, par int) *State {
	return &State{
		LevelID:     id,
		LevelTitle:  title,
		ParMoves:    par,
		Animals:     make(map[string]*Animal),
		Zones:       make(map[string]*Zone),
		Items:       make(map[string]*Item),
		Containers:  make(map[string]*Container),
		Connections: make(map[string]*Connection),
		History:     make([]Action, 0),
	}
}

func (s *State) AddZone(name string, isExit bool) {
	s.Zones[name] = &Zone{Name: name, IsExit: isExit}
}

func (s *State) AddAnimal(name, species, trait, zone string) {
	s.Animals[name] = &Animal{
		Name:      name,
		Species:   species,
		Trait:     trait,
		Zone:      zone,
		Inventory: make([]string, 0),
	}
}

func (s *State) AddItem(name, unlocks, zone string) {
	s.Items[name] = &Item{Name: name, Unlocks: unlocks, Zone: zone}
}

func DefaultContainerEmoji(name string) string {
	lower := strings.ToLower(name)
	switch {
	case strings.Contains(lower, "safe"):
		return "🗄️"
	case strings.Contains(lower, "fridge") || strings.Contains(lower, "cooler"):
		return "🧊"
	case strings.Contains(lower, "crate") || strings.Contains(lower, "box"):
		return "📦"
	case strings.Contains(lower, "vending"):
		return "🎰"
	default:
		return "🗄️"
	}
}

func (s *State) AddContainer(name, lockType, zone string, locked bool, carries ...string) {
	s.Containers[name] = &Container{
		Name:     name,
		Emoji:    DefaultContainerEmoji(name),
		LockType: lockType,
		Locked:   locked,
		Zone:     zone,
		Carries:  carries,
	}
}

func (s *State) AddConnection(from, to string, locked bool, lockType, trait string) {
	key := fmt.Sprintf("%s->%s", from, to)
	s.Connections[key] = &Connection{
		From:     from,
		To:       to,
		Locked:   locked,
		LockType: lockType,
		Trait:    trait,
		OneWay:   false,
	}
}

func (s *State) AddDirectedConnection(from, to string, locked bool, lockType, trait string, oneWay bool) {
	key := fmt.Sprintf("%s->%s", from, to)
	s.Connections[key] = &Connection{
		From:     from,
		To:       to,
		Locked:   locked,
		LockType: lockType,
		Trait:    trait,
		OneWay:   oneWay,
	}
}

func (s *State) Clone() *State {
	cp := NewState(s.LevelID, s.LevelTitle, s.ParMoves)
	cp.MoveCount = s.MoveCount

	for k, v := range s.Zones {
		cp.Zones[k] = &Zone{Name: v.Name, IsExit: v.IsExit}
	}
	for k, v := range s.Animals {
		inv := make([]string, len(v.Inventory))
		copy(inv, v.Inventory)
		cp.Animals[k] = &Animal{
			Name:      v.Name,
			Species:   v.Species,
			Trait:     v.Trait,
			Zone:      v.Zone,
			Inventory: inv,
			Wants:     v.Wants,
			Escaped:   v.Escaped,
		}
	}
	for k, v := range s.Items {
		cp.Items[k] = &Item{Name: v.Name, Unlocks: v.Unlocks, Zone: v.Zone}
	}
	for k, v := range s.Containers {
		carr := make([]string, len(v.Carries))
		copy(carr, v.Carries)
		cp.Containers[k] = &Container{
			Name:     v.Name,
			Emoji:    v.Emoji,
			LockType: v.LockType,
			Locked:   v.Locked,
			Zone:     v.Zone,
			Carries:  carr,
		}
	}
	for k, v := range s.Connections {
		cp.Connections[k] = &Connection{
			From:     v.From,
			To:       v.To,
			Locked:   v.Locked,
			LockType: v.LockType,
			Trait:    v.Trait,
			OneWay:   v.OneWay,
		}
	}
	cp.History = make([]Action, len(s.History))
	copy(cp.History, s.History)
	return cp
}

func (s *State) IsCarrying(animalName, itemName string) bool {
	a, ok := s.Animals[animalName]
	if !ok {
		return false
	}
	for _, it := range a.Inventory {
		if it == itemName {
			return true
		}
	}
	return false
}

func (s *State) HasMatchingKey(animalName, lockType string) bool {
	return s.HasMatchingKeyForConnection(animalName, lockType)
}

func (s *State) HasMatchingKeyForConnection(animalName, lockType string) bool {
	if lockType == "" {
		return true
	}
	a, ok := s.Animals[animalName]
	if !ok {
		return false
	}
	// Lockpick trait can pick padlock or cage_lock (NOT safe_dial on gates)
	if a.Trait == "lockpick" && (lockType == "padlock" || lockType == "cage_lock") {
		return true
	}
	// Heavy trait can force pipe_valve or heavy_grate
	if a.Trait == "heavy" && (lockType == "pipe_valve" || lockType == "heavy_grate") {
		return true
	}
	for _, itemName := range a.Inventory {
		if item, has := s.Items[itemName]; has && item.Unlocks == lockType {
			return true
		}
	}
	return false
}

func (s *State) HasMatchingKeyForContainer(animalName, lockType string) bool {
	if lockType == "" {
		return true
	}
	a, ok := s.Animals[animalName]
	if !ok {
		return false
	}
	// Lockpick trait can pick safe_dial, padlock, or cage_lock on containers
	if a.Trait == "lockpick" && (lockType == "safe_dial" || lockType == "padlock" || lockType == "cage_lock") {
		return true
	}
	// Heavy trait can force pipe_valve or heavy_grate
	if a.Trait == "heavy" && (lockType == "pipe_valve" || lockType == "heavy_grate") {
		return true
	}
	for _, itemName := range a.Inventory {
		if item, has := s.Items[itemName]; has && item.Unlocks == lockType {
			return true
		}
	}
	return false
}

func (s *State) remainingLocksOfType(lockType string) int {
	if lockType == "" {
		return 0
	}
	count := 0
	for _, conn := range s.Connections {
		if conn.Locked && conn.LockType == lockType {
			count++
		}
	}
	for _, c := range s.Containers {
		if c.Locked && c.LockType == lockType {
			count++
		}
	}
	return count
}

func (s *State) consumeKeyIfExhausted(animalName, lockType string) {
	if s.remainingLocksOfType(lockType) > 0 {
		return
	}
	a, ok := s.Animals[animalName]
	if !ok {
		return
	}
	for i, itemName := range a.Inventory {
		if it, has := s.Items[itemName]; has && it.Unlocks == lockType {
			a.Inventory = append(a.Inventory[:i], a.Inventory[i+1:]...)
			it.Zone = ""
			break
		}
	}
}

func (s *State) GetLegalActions() []Action {
	actions := make([]Action, 0)
	if s.IsVictory() {
		return actions
	}

	for _, a := range s.Animals {
		if a.Escaped {
			continue
		}
		// If an animal has unmet cravings (WANTS), they refuse to act until satisfied
		if a.Wants != "" {
			continue
		}

		// 1. ESCAPE if in exit zone and cravings satisfied
		currentZone := s.Zones[a.Zone]
		if currentZone != nil && currentZone.IsExit && a.Wants == "" {
			actions = append(actions, Action{
				Actor:  a.Name,
				Verb:   VerbEscape,
				Target: a.Zone,
			})
		}

		// 2. TAKE uncarried items in current zone
		// Rule: An animal can only carry at most 1 trade/cargo item (items with no unlocks or unlocks == "none")
		for _, it := range s.Items {
			if it.Zone == a.Zone {
				isCargo := it.Unlocks == "" || it.Unlocks == "none"
				if isCargo {
					hasCargo := false
					for _, carriedName := range a.Inventory {
						if carriedItem, ok := s.Items[carriedName]; ok && (carriedItem.Unlocks == "" || carriedItem.Unlocks == "none") {
							hasCargo = true
							break
						}
					}
					if hasCargo {
						continue // Cannot carry more than 1 trade/cargo item
					}
				}
				actions = append(actions, Action{
					Actor:  a.Name,
					Verb:   VerbTake,
					Target: it.Name,
				})
			}
		}

		// 3. UNLOCK_CONTAINER
		for _, c := range s.Containers {
			if c.Zone == a.Zone && c.Locked {
				if s.HasMatchingKeyForContainer(a.Name, c.LockType) {
					actions = append(actions, Action{
						Actor:  a.Name,
						Verb:   VerbUnlockContainer,
						Target: c.Name,
					})
				}
			}
		}

		// 4. UNLOCK_GATE
		for _, conn := range s.Connections {
			if conn.From == a.Zone && conn.Locked {
				if s.HasMatchingKeyForConnection(a.Name, conn.LockType) {
					actions = append(actions, Action{
						Actor:  a.Name,
						Verb:   VerbUnlockGate,
						Target: conn.To,
					})
				}
			}
		}

		// 5. TRAVERSE
		for _, conn := range s.Connections {
			if conn.From == a.Zone && !conn.Locked {
				// Trait constraint check
				if conn.Trait != "" && conn.Trait != a.Trait {
					continue
				}
				actions = append(actions, Action{
					Actor:  a.Name,
					Verb:   VerbTraverse,
					Target: conn.To,
				})
			}
		}

		// 6. TRADE (give or barter item with co-located partner who wants it)
		for _, itemName := range a.Inventory {
			for _, other := range s.Animals {
				if other.Name != a.Name && other.Zone == a.Zone && !other.Escaped && other.Wants == itemName {
					if len(other.Inventory) > 0 {
						for _, rItem := range other.Inventory {
							actions = append(actions, Action{
								Actor:  a.Name,
								Verb:   VerbTrade,
								Target: other.Name,
								Item:   itemName,
								Reward: rItem,
							})
						}
					} else {
						actions = append(actions, Action{
							Actor:  a.Name,
							Verb:   VerbTrade,
							Target: other.Name,
							Item:   itemName,
						})
					}
				}
			}
		}
	}

	return actions
}

func (s *State) ApplyAction(act Action) error {
	a, ok := s.Animals[act.Actor]
	if !ok {
		return fmt.Errorf("unknown animal: %s", act.Actor)
	}
	if a.Escaped {
		return fmt.Errorf("animal %s already escaped", act.Actor)
	}

	switch act.Verb {
	case VerbEscape:
		z, has := s.Zones[a.Zone]
		if !has || !z.IsExit {
			return fmt.Errorf("zone %s is not an exit", a.Zone)
		}
		if a.Wants != "" {
			return fmt.Errorf("animal %s still wants %s", a.Name, a.Wants)
		}
		a.Escaped = true

	case VerbTraverse:
		connKey := fmt.Sprintf("%s->%s", a.Zone, act.Target)
		conn, has := s.Connections[connKey]
		if !has {
			return fmt.Errorf("no connection from %s to %s", a.Zone, act.Target)
		}
		if conn.Locked {
			return fmt.Errorf("connection %s is locked", connKey)
		}
		if conn.Trait != "" && conn.Trait != a.Trait {
			return fmt.Errorf("animal trait %s cannot use %s path", a.Trait, conn.Trait)
		}
		a.Zone = act.Target

	case VerbTake:
		item, has := s.Items[act.Target]
		if !has || item.Zone != a.Zone {
			return fmt.Errorf("item %s not available in zone %s", act.Target, a.Zone)
		}
		isCargo := item.Unlocks == "" || item.Unlocks == "none"
		if isCargo {
			for _, carriedName := range a.Inventory {
				if carriedItem, ok := s.Items[carriedName]; ok && (carriedItem.Unlocks == "" || carriedItem.Unlocks == "none") {
					return fmt.Errorf("animal %s already carrying cargo item %s", a.Name, carriedName)
				}
			}
		}
		item.Zone = "" // picked up
		a.Inventory = append(a.Inventory, act.Target)

	case VerbUnlockGate:
		connKey := fmt.Sprintf("%s->%s", a.Zone, act.Target)
		conn, has := s.Connections[connKey]
		if !has {
			return fmt.Errorf("no connection %s", connKey)
		}
		if !conn.Locked {
			return fmt.Errorf("connection %s is already unlocked", connKey)
		}
		if !s.HasMatchingKeyForConnection(a.Name, conn.LockType) {
			return fmt.Errorf("actor %s has no key for lock %s", a.Name, conn.LockType)
		}
		conn.Locked = false
		// Also unlock return direction if exists
		revKey := fmt.Sprintf("%s->%s", act.Target, a.Zone)
		if revConn, hasRev := s.Connections[revKey]; hasRev {
			revConn.Locked = false
		}
		s.consumeKeyIfExhausted(a.Name, conn.LockType)

	case VerbUnlockContainer:
		c, has := s.Containers[act.Target]
		if !has || c.Zone != a.Zone {
			return fmt.Errorf("container %s not in zone %s", act.Target, a.Zone)
		}
		if !c.Locked {
			return fmt.Errorf("container %s already unlocked", act.Target)
		}
		if !s.HasMatchingKeyForContainer(a.Name, c.LockType) {
			return fmt.Errorf("actor %s has no key for %s", a.Name, c.LockType)
		}
		c.Locked = false
		// Spills carried items onto the zone floor
		for _, itemName := range c.Carries {
			if it, hasIt := s.Items[itemName]; hasIt {
				it.Zone = c.Zone
			}
		}
		c.Carries = nil
		s.consumeKeyIfExhausted(a.Name, c.LockType)

	case VerbTrade:
		other, has := s.Animals[act.Target]
		if !has || other.Zone != a.Zone {
			return fmt.Errorf("cannot trade with %s", act.Target)
		}
		if s.IsCarrying(a.Name, act.Item) {
			// a gives act.Item to other (carrier-initiated)
			foundIdx := -1
			for idx, it := range a.Inventory {
				if it == act.Item {
					foundIdx = idx
					break
				}
			}
			a.Inventory = append(a.Inventory[:foundIdx], a.Inventory[foundIdx+1:]...)
			other.Inventory = append(other.Inventory, act.Item)
			other.Wants = ""

			if act.Reward != "" {
				rIdx := -1
				for idx, it := range other.Inventory {
					if it == act.Reward {
						rIdx = idx
						break
					}
				}
				if rIdx != -1 {
					other.Inventory = append(other.Inventory[:rIdx], other.Inventory[rIdx+1:]...)
					a.Inventory = append(a.Inventory, act.Reward)
				}
			}
		} else if s.IsCarrying(other.Name, act.Item) {
			// other gives act.Item to a (receiver-initiated)
			foundIdx := -1
			for idx, it := range other.Inventory {
				if it == act.Item {
					foundIdx = idx
					break
				}
			}
			other.Inventory = append(other.Inventory[:foundIdx], other.Inventory[foundIdx+1:]...)
			a.Inventory = append(a.Inventory, act.Item)
			a.Wants = ""

			if act.Reward != "" {
				rIdx := -1
				for idx, it := range a.Inventory {
					if it == act.Reward {
						rIdx = idx
						break
					}
				}
				if rIdx != -1 {
					a.Inventory = append(a.Inventory[:rIdx], a.Inventory[rIdx+1:]...)
					other.Inventory = append(other.Inventory, act.Reward)
				}
			}
		} else {
			return fmt.Errorf("neither %s nor %s carries %s", a.Name, other.Name, act.Item)
		}

	case VerbWait:
		// No-op turn pass

	default:
		return fmt.Errorf("unsupported verb: %s", act.Verb)
	}

	s.MoveCount++
	s.History = append(s.History, act)
	return nil
}

func (s *State) IsVictory() bool {
	if len(s.Animals) == 0 {
		return false
	}
	for _, a := range s.Animals {
		if !a.Escaped {
			return false
		}
	}
	return true
}

func (s *State) Fingerprint() string {
	var sb strings.Builder
	// Sort animal names
	names := make([]string, 0, len(s.Animals))
	for n := range s.Animals {
		names = append(names, n)
	}
	sort.Strings(names)
	for _, n := range names {
		a := s.Animals[n]
		inv := make([]string, len(a.Inventory))
		copy(inv, a.Inventory)
		sort.Strings(inv)
		sb.WriteString(fmt.Sprintf("%s:%s:%t:%s:%s|", a.Name, a.Zone, a.Escaped, a.Wants, strings.Join(inv, ",")))
	}
	// Sort containers
	contNames := make([]string, 0, len(s.Containers))
	for c := range s.Containers {
		contNames = append(contNames, c)
	}
	sort.Strings(contNames)
	for _, c := range contNames {
		cont := s.Containers[c]
		sb.WriteString(fmt.Sprintf("%s:%t|", cont.Name, cont.Locked))
	}
	// Sort items
	itemNames := make([]string, 0, len(s.Items))
	for it := range s.Items {
		itemNames = append(itemNames, it)
	}
	sort.Strings(itemNames)
	for _, it := range itemNames {
		item := s.Items[it]
		sb.WriteString(fmt.Sprintf("%s:%s|", item.Name, item.Zone))
	}
	// Sort locks
	connKeys := make([]string, 0, len(s.Connections))
	for k := range s.Connections {
		connKeys = append(connKeys, k)
	}
	sort.Strings(connKeys)
	for _, k := range connKeys {
		if s.Connections[k].Locked {
			sb.WriteString(k + "|")
		}
	}
	return sb.String()
}

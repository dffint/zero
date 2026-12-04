package generate

import (
	"math/rand"
	"strings"
	"zoo-eval/pkg/relate"
)

type AnimalArchetype struct {
	ID           string
	Name         string
	Species      string
	Trait        string
	Emoji        string
	FavoriteFood string
	FoodEmoji    string
}

type ContainerArchetype struct {
	ID       string
	Name     string
	Emoji    string
	LockType string
	KeyName  string
	KeyEmoji string
}

type ZoneTheme struct {
	ID       string
	Name     string
	IsExit   bool
	MinLevel int
}

type Motif struct {
	ID             string
	Name           string
	Operator       string // SHORTCUT_TRAIT, LOCK_AND_KEY, CONTAINER, BARTER
	Trait          string
	Icon           string
	LockType       string
	ContainerType  string
	Emoji          string
	RewardCategory string
	Description    string
}

type Catalog struct {
	Animals      []AnimalArchetype
	Containers   []ContainerArchetype
	ZoneThemes   []ZoneTheme
	Motifs       []Motif
	byOperator   map[string][]Motif
}

// DefaultCatalog returns the canonical campaign archetypes and motifs as an in-memory baseline
func DefaultCatalog() *Catalog {
	c := &Catalog{
		Animals: []AnimalArchetype{
			{ID: "monkey_milo", Name: "Milo", Species: "Monkey", Trait: "climber", Emoji: "🐒", FavoriteFood: "Banana", FoodEmoji: "🍌"},
			{ID: "octopus_inky", Name: "Inky", Species: "Octopus", Trait: "aquatic", Emoji: "🐙", FavoriteFood: "Fish", FoodEmoji: "🐟"},
			{ID: "raccoon_bandit", Name: "Bandit", Species: "Raccoon", Trait: "lockpick", Emoji: "🦝", FavoriteFood: "Apple", FoodEmoji: "🍎"},
			{ID: "elephant_ellie", Name: "Ellie", Species: "Elephant", Trait: "heavy", Emoji: "🐘", FavoriteFood: "Peanuts", FoodEmoji: "🥜"},
			{ID: "penguin_waddles", Name: "Waddles", Species: "Penguin", Trait: "swimmer", Emoji: "🐧", FavoriteFood: "Fish", FoodEmoji: "🐟"},
		},
		Containers: []ContainerArchetype{
			{ID: "cont_safe", Name: "Safe", Emoji: "🗄️", LockType: "safe_dial", KeyName: "Safe Combination", KeyEmoji: "🔢"},
			{ID: "cont_crate", Name: "Crate", Emoji: "📦", LockType: "padlock", KeyName: "Brass Key", KeyEmoji: "🔑"},
			{ID: "cont_fridge", Name: "Fridge", Emoji: "🧊", LockType: "padlock", KeyName: "Cooler Key", KeyEmoji: "🔑"},
			{ID: "cont_vending", Name: "Vending Machine", Emoji: "🎰", LockType: "coin_slot", KeyName: "Token", KeyEmoji: "🪙"},
		},
		ZoneThemes: []ZoneTheme{
			{ID: "zt_enclosure", Name: "Enclosure", MinLevel: 1},
			{ID: "zt_plaza", Name: "Main Plaza", MinLevel: 1},
			{ID: "zt_foodcourt", Name: "Food Court", MinLevel: 2},
			{ID: "zt_giftshop", Name: "Gift Shop", MinLevel: 2},
			{ID: "zt_touchtank", Name: "Touch Tank", MinLevel: 1},
			{ID: "zt_reptile", Name: "Reptile Pavilion", MinLevel: 3},
			{ID: "zt_service", Name: "Service Hallway", MinLevel: 1},
			{ID: "zt_security", Name: "Security Office", MinLevel: 2},
			{ID: "zt_maintenance", Name: "Maintenance Bay", MinLevel: 3},
			{ID: "zt_rooftop", Name: "Rooftop Terrace", MinLevel: 4},
			{ID: "zt_exit", Name: "Service Exit", IsExit: true, MinLevel: 1},
		},
		Motifs: []Motif{
			{ID: "heavy_crate_smash", Name: "Smashable Wooden Crate", Operator: "SHORTCUT_TRAIT", Trait: "heavy", Icon: "📦💥", Description: "A heavy wooden shipping crate blocks a narrow gap."},
			{ID: "climber_vent_access", Name: "Overhead Air Vent", Operator: "SHORTCUT_TRAIT", Trait: "climber", Icon: "🪟", Description: "An elevated air duct accessible only to agile climbers."},
			{ID: "aquatic_drain_pipe", Name: "Flooded Drainage Pipe", Operator: "SHORTCUT_TRAIT", Trait: "aquatic", Icon: "🌊", Description: "A submerged drainage tunnel linking aquatic chambers."},
			{ID: "swimmer_waterway", Name: "Deep Water Channel", Operator: "SHORTCUT_TRAIT", Trait: "swimmer", Icon: "🏊", Description: "A water channel navigable by swimming animals."},
			{ID: "security_padlock_gate", Name: "Padlocked Security Gate", Operator: "LOCK_AND_KEY", LockType: "padlock", Icon: "🔒", Description: "A heavy chain and padlock securing a doorway."},
			{ID: "high_sec_safe_dial", Name: "Combination Security Door", Operator: "LOCK_AND_KEY", LockType: "security_gate", Icon: "🔐", Description: "A high-security security gate requiring an authorized keycard or code."},
			{ID: "pipe_valve_barrier", Name: "Pressurized Pipe Valve", Operator: "LOCK_AND_KEY", LockType: "pipe_valve", Icon: "🚰", Description: "A pressurized water valve gate requiring a wrench or heavy force."},
			{ID: "vending_machine_cache", Name: "Vending Machine Cache", Operator: "CONTAINER", ContainerType: "Vending Machine", Emoji: "🎰", LockType: "coin_slot", RewardCategory: "food", Description: "A coin-operated vending machine stocked with treats."},
			{ID: "office_wall_safe", Name: "Office Wall Safe", Operator: "CONTAINER", ContainerType: "Safe", Emoji: "🗄️", LockType: "safe_dial", RewardCategory: "key", Description: "A reinforced wall safe holding keys or combinations."},
			{ID: "storage_shipping_crate", Name: "Storage Shipping Crate", Operator: "CONTAINER", ContainerType: "Crate", Emoji: "📦", LockType: "padlock", RewardCategory: "key", Description: "A padlocked shipping crate containing supplies."},
			{ID: "cravings_barter_trade", Name: "Animal Craving Barter", Operator: "BARTER", Description: "An animal colleague craves their favorite treat before relinquishing an essential key."},
		},
	}
	c.indexMotifs()
	return c
}

func (c *Catalog) indexMotifs() {
	c.byOperator = make(map[string][]Motif)
	for _, m := range c.Motifs {
		c.byOperator[m.Operator] = append(c.byOperator[m.Operator], m)
	}
}

// LoadCatalogFromDatabase queries a .rl store (like zoo-seed.rl) and builds a Catalog
func LoadCatalogFromDatabase(dbPath string) (*Catalog, error) {
	client := relate.NewClient(dbPath)

	cat := &Catalog{}

	// 1. Animals
	animalRows, err := client.Query("MATCH (a:AnimalArchetype) RETURN a.id AS id, a.name AS name, a.species AS species, a.trait AS trait, a.emoji AS emoji, a.favoriteFood AS food, a.foodEmoji AS foodEmoji")
	if err == nil && len(animalRows) > 0 {
		for _, r := range animalRows {
			cat.Animals = append(cat.Animals, AnimalArchetype{
				ID:           getString(r, "id"),
				Name:         getString(r, "name"),
				Species:      getString(r, "species"),
				Trait:        getString(r, "trait"),
				Emoji:        getString(r, "emoji"),
				FavoriteFood: getString(r, "food"),
				FoodEmoji:    getString(r, "foodEmoji"),
			})
		}
	}

	// 2. Containers
	contRows, err := client.Query("MATCH (c:ContainerArchetype) RETURN c.id AS id, c.name AS name, c.emoji AS emoji, c.lockType AS lockType, c.keyName AS keyName, c.keyEmoji AS keyEmoji")
	if err == nil && len(contRows) > 0 {
		for _, r := range contRows {
			cat.Containers = append(cat.Containers, ContainerArchetype{
				ID:       getString(r, "id"),
				Name:     getString(r, "name"),
				Emoji:    getString(r, "emoji"),
				LockType: getString(r, "lockType"),
				KeyName:  getString(r, "keyName"),
				KeyEmoji: getString(r, "keyEmoji"),
			})
		}
	}

	// 3. Zone Themes
	zoneRows, err := client.Query("MATCH (z:ZoneTheme) RETURN z.id AS id, z.name AS name, z.isExit AS isExit, z.minLevel AS minLevel")
	if err == nil && len(zoneRows) > 0 {
		for _, r := range zoneRows {
			isExit := false
			if v, ok := r["isExit"].(bool); ok {
				isExit = v
			}
			cat.ZoneThemes = append(cat.ZoneThemes, ZoneTheme{
				ID:     getString(r, "id"),
				Name:   getString(r, "name"),
				IsExit: isExit,
			})
		}
	}

	// 4. Motifs
	motifRows, err := client.Query("MATCH (m:Motif) RETURN m.id AS id, m.name AS name, m.operator AS op, m.trait AS trait, m.icon AS icon, m.lockType AS lockType, m.containerType AS containerType, m.emoji AS emoji, m.rewardCategory AS rewardCategory, m.description AS desc")
	if err == nil && len(motifRows) > 0 {
		for _, r := range motifRows {
			cat.Motifs = append(cat.Motifs, Motif{
				ID:             getString(r, "id"),
				Name:           getString(r, "name"),
				Operator:       getString(r, "op"),
				Trait:          getString(r, "trait"),
				Icon:           getString(r, "icon"),
				LockType:       getString(r, "lockType"),
				ContainerType:  getString(r, "containerType"),
				Emoji:          getString(r, "emoji"),
				RewardCategory: getString(r, "rewardCategory"),
				Description:    getString(r, "desc"),
			})
		}
	}

	// Fallback to default catalog if empty database
	if len(cat.Motifs) == 0 {
		return DefaultCatalog(), nil
	}

	cat.indexMotifs()
	return cat, nil
}

func getString(r map[string]interface{}, key string) string {
	if v, ok := r[key].(string); ok {
		return v
	}
	return ""
}

func (c *Catalog) SampleMotif(op string, rng *rand.Rand) *Motif {
	list := c.byOperator[op]
	if len(list) == 0 {
		return nil
	}
	m := list[rng.Intn(len(list))]
	return &m
}

func (c *Catalog) FindAnimalBySpecies(species string) *AnimalArchetype {
	sp := strings.ToLower(species)
	for i := range c.Animals {
		if strings.ToLower(c.Animals[i].Species) == sp || strings.ToLower(c.Animals[i].Name) == sp {
			return &c.Animals[i]
		}
	}
	return nil
}

func (c *Catalog) FindContainerByName(name string) *ContainerArchetype {
	nm := strings.ToLower(name)
	for i := range c.Containers {
		if strings.ToLower(c.Containers[i].Name) == nm {
			return &c.Containers[i]
		}
	}
	return nil
}

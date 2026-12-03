package generate

import (
	"fmt"
	"strings"
	"zoo-eval/pkg/game"
	"zoo-eval/pkg/relate"
)

func AnimalFavoriteFood(species string) string {
	switch strings.ToLower(species) {
	case "monkey":
		return "Banana"
	case "octopus":
		return "Fish"
	case "elephant":
		return "Peanuts"
	case "raccoon":
		return "Apple"
	case "penguin":
		return "Fish"
	default:
		return "Peanuts"
	}
}

type SquadMember struct {
	Name        string
	Species     string
	Trait       string
	StartZone   string
	ZoneEmoji   string
	AnimalEmoji string
}

var SquadRoster = []SquadMember{
	{
		Name:        "Milo",
		Species:     "Monkey",
		Trait:       "climber",
		StartZone:   "Primate Enclosure",
		ZoneEmoji:   "🌿",
		AnimalEmoji: "🐒",
	},
	{
		Name:        "Inky",
		Species:     "Octopus",
		Trait:       "aquatic",
		StartZone:   "Touch Tank",
		ZoneEmoji:   "💧",
		AnimalEmoji: "🐙",
	},
	{
		Name:        "Bandit",
		Species:     "Raccoon",
		Trait:       "lockpick",
		StartZone:   "Maintenance Shed",
		ZoneEmoji:   "🔧",
		AnimalEmoji: "🦝",
	},
	{
		Name:        "Ellie",
		Species:     "Elephant",
		Trait:       "heavy",
		StartZone:   "Savanna Yard",
		ZoneEmoji:   "🌾",
		AnimalEmoji: "🐘",
	},
	{
		Name:        "Waddles",
		Species:     "Penguin",
		Trait:       "swimmer",
		StartZone:   "Penguin Cove",
		ZoneEmoji:   "🧊",
		AnimalEmoji: "🐧",
	},
}

// CreateSquadSeed creates a procedural starting level with N animals (1 to 5).
func CreateSquadSeed(levelID, squadSize int) *game.State {
	return CreateSquadSeedWithCatalog(levelID, squadSize, DefaultCatalog())
}

// CreateSquadSeedWithCatalog creates a starting level with animals configured from Catalog
func CreateSquadSeedWithCatalog(levelID, squadSize int, catalog *Catalog) *game.State {
	roster := SquadRoster
	if catalog != nil && len(catalog.Animals) > 0 {
		var catRoster []SquadMember
		for _, a := range catalog.Animals {
			zoneName := fmt.Sprintf("%s Enclosure", a.Name)
			if a.Name == "Inky" {
				zoneName = "Touch Tank"
			} else if a.Name == "Bandit" {
				zoneName = "Maintenance Shed"
			} else if a.Name == "Ellie" {
				zoneName = "Savanna Yard"
			} else if a.Name == "Waddles" {
				zoneName = "Penguin Cove"
			}
			catRoster = append(catRoster, SquadMember{
				Name:        a.Name,
				Species:     a.Species,
				Trait:       a.Trait,
				StartZone:   zoneName,
				ZoneEmoji:   "🌿",
				AnimalEmoji: a.Emoji,
			})
		}
		if len(catRoster) > 0 {
			roster = catRoster
		}
	}

	if squadSize < 1 {
		squadSize = 1
	}
	if squadSize > len(roster) {
		squadSize = len(roster)
	}

	title := fmt.Sprintf("Squad %d Infiltration", squadSize)
	state := game.NewState(levelID, title, 4)

	// Central Hub & Exit
	plaza := "Main Plaza"
	exit := "Service Exit"
	state.AddZone(plaza, false)
	state.AddZone(exit, true)

	// Central corridor to exit - gated by default
	exitLockType := "exit_gate"
	state.AddConnection(plaza, exit, true, exitLockType, "")
	state.AddConnection(exit, plaza, true, exitLockType, "")

	// Place exit keycard in one of the squad's enclosures so baseline seed is solvable
	keyZone := roster[0].StartZone
	if squadSize > 1 {
		keyZone = roster[squadSize-1].StartZone
	}
	state.AddItem("Exit Keycard", exitLockType, keyZone)

	// Add each squad member in their own zone
	for i := 0; i < squadSize; i++ {
		member := roster[i]
		state.AddZone(member.StartZone, false)
		state.AddAnimal(member.Name, member.Species, member.Trait, member.StartZone)

		// Connect animal zone to Main Plaza
		state.AddConnection(member.StartZone, plaza, false, "", "")
		state.AddConnection(plaza, member.StartZone, false, "", "")
	}

	return state
}

// LoadLevelSeed loads an existing level from the Relate database as a generation seed
func LoadLevelSeed(client *relate.Client, levelID int) (*game.State, error) {
	return client.LoadLevelState(levelID)
}

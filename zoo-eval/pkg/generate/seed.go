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
		Name:        "Barnaby",
		Species:     "Elephant",
		Trait:       "heavy",
		StartZone:   "Savanna Yard",
		ZoneEmoji:   "🌾",
		AnimalEmoji: "🐘",
	},
	{
		Name:        "Bandit",
		Species:     "Raccoon",
		Trait:       "lockpick",
		StartZone:   "Maintenance Shed",
		ZoneEmoji:   "🔧",
		AnimalEmoji: "🦝",
	},
}

// CreateSquadSeed creates a procedural starting level with N animals (1 to 4).
// Each animal begins in their specialized enclosure, all connected to a central Main Plaza,
// which connects to the Service Exit.
func CreateSquadSeed(levelID, squadSize int) *game.State {
	if squadSize < 1 {
		squadSize = 1
	}
	if squadSize > len(SquadRoster) {
		squadSize = len(SquadRoster)
	}

	title := fmt.Sprintf("Squad %d Infiltration", squadSize)
	state := game.NewState(levelID, title, 4)

	// Central Hub & Exit
	plaza := "Main Plaza"
	exit := "Service Exit"
	state.AddZone(plaza, false)
	state.AddZone(exit, true)

	// Central corridor to exit
	state.AddConnection(plaza, exit, false, "", "")
	state.AddConnection(exit, plaza, false, "", "")

	// Add each squad member in their own zone
	for i := 0; i < squadSize; i++ {
		member := SquadRoster[i]
		state.AddZone(member.StartZone, false)
		state.AddAnimal(member.Name, member.Species, member.Trait, member.StartZone)

		// Link enclosure to Main Plaza (bidirectional)
		state.AddConnection(member.StartZone, plaza, false, "", "")
		state.AddConnection(plaza, member.StartZone, false, "", "")
	}

	return state
}

// LoadLevelSeed loads an existing level from RelateDB to use as an evolutionary seed.
func LoadLevelSeed(client *relate.Client, levelID int) (*game.State, error) {
	st, err := client.LoadLevelState(levelID)
	if err != nil {
		return nil, fmt.Errorf("failed to load level %d as seed: %w", levelID, err)
	}
	return st, nil
}

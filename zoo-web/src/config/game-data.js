/**
 * Consolidated Game Data & Metadata
 *
 * Single source of truth for character quotes, item dossier intel,
 * and Studio Palette entity spawn definitions.
 */

export const CANNED_QUOTES = {
  Monkey: {
    ready: "I'm agile enough for any air vent. Where to next?",
    blocked: (want) => `No climbing on an empty stomach! Bring me ${want} first.`
  },
  Octopus: {
    ready: "Eight arms ready. Point me at a pipe or a keycard!",
    blocked: (want) => `Blub... I'm not budging until someone brings me ${want}.`
  },
  Elephant: {
    ready: "Heavyweight reporting in. Need something smashed or moved?",
    blocked: (want) => `I could really go for ${want} right now...`
  },
  Raccoon: {
    ready: "No lock or safe can keep me out. What's the target?",
    blocked: (want) => `Can't concentrate on safecracking without ${want}.`
  },
  Penguin: {
    ready: "Waddling into position! Ready for the exchange.",
    blocked: (want) => `I won't trade my pass without delicious ${want}!`
  },
  Snake: {
    ready: "Slithering silently through the vents. Point the way.",
    blocked: (want) => `Sss... I need ${want} before I slither any further.`
  },
  Fox: {
    ready: "Quick paws and sharp eyes. Ready to pick any lock.",
    blocked: (want) => `A hungry fox is a sloppy thief! Get me ${want}.`
  },
  Bear: {
    ready: "Big muscles standing by. Just point at the obstacle.",
    blocked: (want) => `Grrr... Need some ${want} before doing heavy lifting.`
  },
  Guard: {
    patrol: "All quiet on my watch. Nothing gets past security!"
  },
  Default: {
    ready: "Standing by for orders.",
    blocked: (want) => `I need ${want} before I can help!`
  }
};

export const ITEM_INTEL = {
  Peanuts: {
    calories: "567 kcal",
    weight: "0.2 kg",
    note: "Roasted and salted. Irresistible to pachyderms."
  },
  "Fresh Fish": {
    calories: "206 kcal",
    weight: "0.8 kg",
    note: "Freshly caught. A favorite snack for clever cephalopods."
  },
  Fish: {
    calories: "206 kcal",
    weight: "0.8 kg",
    note: "Chilled fish. Irresistible to aquatic species and hungry penguins."
  },
  Banana: {
    calories: "105 kcal",
    weight: "0.15 kg",
    note: "High-potassium fuel for agile vent climbers."
  },
  Apple: {
    calories: "95 kcal",
    weight: "0.18 kg",
    note: "Crisp red apple. A refreshing treat for bears and primates."
  },
  Token: {
    calories: "0 kcal",
    weight: "0.01 kg",
    note: "Brass arcade/vending token. Fits standard coin slots."
  },
  Keycard: {
    calories: "0 kcal",
    weight: "0.02 kg",
    note: "RFID Level-2 pass. Swipes open magnetic security gates."
  },
  "Master Keycard": {
    calories: "0 kcal",
    weight: "0.02 kg",
    note: "Highest clearance master card. Unlocks perimeter exits."
  },
  "East Key": {
    calories: "0 kcal",
    weight: "0.05 kg",
    note: "Heavy brass key engraved with an 'E' symbol."
  },
  "Brass Key": {
    calories: "0 kcal",
    weight: "0.04 kg",
    note: "Vintage brass key with notched wards. Opens padlocks."
  },
  Wrench: {
    calories: "0 kcal",
    weight: "1.4 kg",
    note: "Heavy steel tool built for manual pipe valves."
  },
  Default: {
    calories: "—",
    weight: "0.5 kg",
    note: "Useful item found on the zoo grounds."
  }
};

export const PALETTE_TABS = {
  Animals: [
    { label: "Animal", emoji: "🐒", name: "Milo", species: "Monkey", trait: "climber" },
    { label: "Animal", emoji: "🐍", name: "Sally", species: "Snake", trait: "climber" },
    { label: "Animal", emoji: "🐙", name: "Inky", species: "Octopus", trait: "aquatic" },
    { label: "Animal", emoji: "🐧", name: "Waddles", species: "Penguin", trait: "aquatic" },
    { label: "Animal", emoji: "🐘", name: "Ellie", species: "Elephant", trait: "heavy" },
    { label: "Animal", emoji: "🐻", name: "Brutus", species: "Bear", trait: "heavy" },
    { label: "Animal", emoji: "🦝", name: "Bandit", species: "Raccoon", trait: "lockpick" },
    { label: "Animal", emoji: "🦊", name: "Sly", species: "Fox", trait: "lockpick" }
  ],
  Items: [
    { label: "Item", emoji: "🥜", name: "Peanuts" },
    { label: "Item", emoji: "🐟", name: "Fish" },
    { label: "Item", emoji: "🍌", name: "Banana" },
    { label: "Item", emoji: "🍎", name: "Apple" },
    { label: "Item", emoji: "🪪", name: "Keycard", unlocks: "security_gate" },
    { label: "Item", emoji: "🔧", name: "Wrench", unlocks: "pipe_valve" },
    { label: "Item", emoji: "🗝️", name: "Brass Key", unlocks: "padlock" },
    { label: "Item", emoji: "🪙", name: "Token", unlocks: "coin_slot" }
  ],
  Containers: [
    { label: "Container", emoji: "🗄️", name: "Wall Safe", lockType: "safe_dial", locked: true },
    { label: "Container", emoji: "🧊", name: "Padlocked Fridge", lockType: "padlock", locked: true },
    { label: "Container", emoji: "📦", name: "Storage Crate", lockType: "heavy_grate", locked: true },
    { label: "Container", emoji: "🎰", name: "Vending Machine", lockType: "coin_slot", locked: true }
  ],
  Enclosures: [
    { label: "Zone", emoji: "🌿", name: "Primate Pen", biome: "grass" },
    { label: "Zone", emoji: "💧", name: "Aquarium", biome: "water" },
    { label: "Zone", emoji: "🏜️", name: "Savannah", biome: "sand" },
    { label: "Zone", emoji: "❄️", name: "Arctic Pool", biome: "ice" },
    { label: "Zone", emoji: "⛲", name: "Main Plaza", biome: "plaza" },
    { label: "Zone", emoji: "🍔", name: "Food Court", biome: "plaza" },
    { label: "Zone", emoji: "⚙️", name: "Pump Room", biome: "metal" },
    { label: "Zone", emoji: "🚪", name: "Service Exit", biome: "exit", isExit: true }
  ]
};

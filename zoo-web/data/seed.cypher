// ==============================================================================
// Zoo Escape Design & Seed Catalog
// Defines animal archetypes, foods, containers, zone themes, and graph motifs.
// Compiled into data/zoo-seed.rl for use by zoo-eval and zoo-gen.
// ==============================================================================

// --- Animal Archetypes & Canonical Foods ---
CREATE (:AnimalArchetype {
  id: "monkey_milo",
  name: "Milo",
  species: "Monkey",
  trait: "climber",
  emoji: "🐒",
  favoriteFood: "Banana",
  foodEmoji: "🍌"
});

CREATE (:AnimalArchetype {
  id: "octopus_inky",
  name: "Inky",
  species: "Octopus",
  trait: "aquatic",
  emoji: "🐙",
  favoriteFood: "Fish",
  foodEmoji: "🐟"
});

CREATE (:AnimalArchetype {
  id: "raccoon_bandit",
  name: "Bandit",
  species: "Raccoon",
  trait: "lockpick",
  emoji: "🦝",
  favoriteFood: "Apple",
  foodEmoji: "🍎"
});

CREATE (:AnimalArchetype {
  id: "elephant_ellie",
  name: "Ellie",
  species: "Elephant",
  trait: "heavy",
  emoji: "🐘",
  favoriteFood: "Peanuts",
  foodEmoji: "🥜"
});

CREATE (:AnimalArchetype {
  id: "penguin_waddles",
  name: "Waddles",
  species: "Penguin",
  trait: "swimmer",
  emoji: "🐧",
  favoriteFood: "Fish",
  foodEmoji: "🐟"
});

// --- Container Archetypes ---
CREATE (:ContainerArchetype {
  id: "cont_safe",
  name: "Safe",
  emoji: "🗄️",
  lockType: "safe_dial",
  keyName: "Safe Combination",
  keyEmoji: "🔢"
});

CREATE (:ContainerArchetype {
  id: "cont_crate",
  name: "Crate",
  emoji: "📦",
  lockType: "padlock",
  keyName: "Brass Key",
  keyEmoji: "🔑"
});

CREATE (:ContainerArchetype {
  id: "cont_fridge",
  name: "Fridge",
  emoji: "🧊",
  lockType: "padlock",
  keyName: "Cooler Key",
  keyEmoji: "🔑"
});

CREATE (:ContainerArchetype {
  id: "cont_vending",
  name: "Vending Machine",
  emoji: "🎰",
  lockType: "coin_slot",
  keyName: "Token",
  keyEmoji: "🪙"
});

// --- Zone Themes ---
CREATE (:ZoneTheme {id: "zt_enclosure", name: "Enclosure", minLevel: 1});
CREATE (:ZoneTheme {id: "zt_plaza", name: "Main Plaza", minLevel: 1});
CREATE (:ZoneTheme {id: "zt_foodcourt", name: "Food Court", minLevel: 2});
CREATE (:ZoneTheme {id: "zt_giftshop", name: "Gift Shop", minLevel: 2});
CREATE (:ZoneTheme {id: "zt_touchtank", name: "Touch Tank", minLevel: 1});
CREATE (:ZoneTheme {id: "zt_reptile", name: "Reptile Pavilion", minLevel: 3});
CREATE (:ZoneTheme {id: "zt_service", name: "Service Hallway", minLevel: 1});
CREATE (:ZoneTheme {id: "zt_security", name: "Security Office", minLevel: 2});
CREATE (:ZoneTheme {id: "zt_maintenance", name: "Maintenance Bay", minLevel: 3});
CREATE (:ZoneTheme {id: "zt_rooftop", name: "Rooftop Terrace", minLevel: 4});
CREATE (:ZoneTheme {id: "zt_exit", name: "Service Exit", isExit: true, minLevel: 1});

// --- Graph Rewrite Motifs ---

// 1. Physical Trait Shortcuts (Bypasses)
CREATE (:Motif {
  id: "heavy_crate_smash",
  name: "Smashable Wooden Crate",
  operator: "SHORTCUT_TRAIT",
  trait: "heavy",
  icon: "📦💥",
  description: "A heavy wooden shipping crate blocks a narrow gap."
});

CREATE (:Motif {
  id: "climber_vent_access",
  name: "Overhead Air Vent",
  operator: "SHORTCUT_TRAIT",
  trait: "climber",
  icon: "🪟",
  description: "An elevated air duct accessible only to agile climbers."
});

CREATE (:Motif {
  id: "aquatic_drain_pipe",
  name: "Flooded Drainage Pipe",
  operator: "SHORTCUT_TRAIT",
  trait: "aquatic",
  icon: "🌊",
  description: "A submerged drainage tunnel linking aquatic chambers."
});

CREATE (:Motif {
  id: "swimmer_waterway",
  name: "Deep Water Channel",
  operator: "SHORTCUT_TRAIT",
  trait: "swimmer",
  icon: "🏊",
  description: "A water channel navigable by swimming animals."
});

// 2. Lock & Key Barriers
CREATE (:Motif {
  id: "security_padlock_gate",
  name: "Padlocked Security Gate",
  operator: "LOCK_AND_KEY",
  lockType: "padlock",
  icon: "🔒",
  description: "A heavy chain and padlock securing a doorway."
});

CREATE (:Motif {
  id: "high_sec_safe_dial",
  name: "Combination Security Door",
  operator: "LOCK_AND_KEY",
  lockType: "safe_dial",
  icon: "🔐",
  description: "A dial-locked security gate requiring a combination code."
});

CREATE (:Motif {
  id: "pipe_valve_barrier",
  name: "Pressurized Pipe Valve",
  operator: "LOCK_AND_KEY",
  lockType: "pipe_valve",
  icon: "🚰",
  description: "A pressurized water valve gate requiring a wrench or heavy force."
});

// 3. Container Vaults
CREATE (:Motif {
  id: "vending_machine_cache",
  name: "Vending Machine Cache",
  operator: "CONTAINER",
  containerType: "Vending Machine",
  emoji: "🎰",
  lockType: "coin_slot",
  rewardCategory: "food",
  description: "A coin-operated vending machine stocked with treats."
});

CREATE (:Motif {
  id: "office_wall_safe",
  name: "Office Wall Safe",
  operator: "CONTAINER",
  containerType: "Safe",
  emoji: "🗄️",
  lockType: "safe_dial",
  rewardCategory: "key",
  description: "A reinforced wall safe holding keys or combinations."
});

CREATE (:Motif {
  id: "storage_shipping_crate",
  name: "Storage Shipping Crate",
  operator: "CONTAINER",
  containerType: "Crate",
  emoji: "📦",
  lockType: "padlock",
  rewardCategory: "key",
  description: "A padlocked shipping crate containing supplies."
});

// 4. Animal Barter Trade
CREATE (:Motif {
  id: "cravings_barter_trade",
  name: "Animal Craving Barter",
  operator: "BARTER",
  description: "An animal colleague craves their favorite treat before relinquishing an essential key."
});

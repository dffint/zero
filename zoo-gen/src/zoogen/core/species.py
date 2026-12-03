"""Species registry and emoji lookups for canonical and novel animals."""

from typing import Dict, Optional, Tuple

# Canonical characters from the official Zoo Escape campaign (levels 1-7)
CANONICAL_CHARACTERS: Dict[str, Dict[str, str]] = {
    "monkey": {"name": "Milo", "species": "Monkey", "trait": "climber", "emoji": "🐒"},
    "octopus": {"name": "Inky", "species": "Octopus", "trait": "aquatic", "emoji": "🐙"},
    "raccoon": {"name": "Bandit", "species": "Raccoon", "trait": "lockpick", "emoji": "🦝"},
    "elephant": {"name": "Ellie", "species": "Elephant", "trait": "heavy", "emoji": "🐘"},
    "penguin": {"name": "Waddles", "species": "Penguin", "trait": "swimmer", "emoji": "🐧"},
}

# Extended emoji directory for novel animals
EXTENDED_SPECIES_EMOJIS: Dict[str, str] = {
    "dog": "🐕",
    "cat": "🐈",
    "mouse": "🐭",
    "rat": "🐀",
    "hamster": "🐹",
    "rabbit": "🐇",
    "fox": "🦊",
    "bear": "🐻",
    "panda": "🐼",
    "koala": "🐨",
    "tiger": "🐅",
    "lion": "🦁",
    "cow": "🐄",
    "pig": "🐖",
    "frog": "🐸",
    "turtle": "🐢",
    "lizard": "🦎",
    "snake": "🐍",
    "crocodile": "🐊",
    "whale": "🐋",
    "dolphin": "🐬",
    "fish": "🐟",
    "shark": "🦈",
    "seal": "🦭",
    "bird": "🐦",
    "eagle": "🦅",
    "duck": "🦆",
    "owl": "🦉",
    "bat": "🦇",
    "wolf": "🐺",
    "horse": "🐎",
    "zebra": "🦓",
    "giraffe": "🦒",
    "deer": "🦌",
    "kangaroo": "🦘",
    "badger": "🦡",
    "otter": "🦦",
    "beaver": "🦫",
    "hedgehog": "🦔",
    "sloth": "🦥",
}

DEFAULT_ANIMAL_EMOJI = "🐾"
DEFAULT_ANIMAL_TRAIT = "standard"


def lookup_species_defaults(
    species: Optional[str] = None,
    name: Optional[str] = None,
) -> Dict[str, str]:
    """
    Resolve defaults for an animal given its species or name.
    Matches canonical characters first (e.g. 'Milo' or 'Monkey'),
    then checks extended species dictionary, or falls back to standard traits.
    """
    key = (species or name or "").strip().lower()

    # Check canonical campaign roster
    if key in CANONICAL_CHARACTERS:
        return CANONICAL_CHARACTERS[key].copy()

    # Check canonical by name
    for cdata in CANONICAL_CHARACTERS.values():
        if cdata["name"].lower() == key:
            return cdata.copy()

    # Novel animal resolution
    sp_clean = (species or name or "Animal").capitalize()
    emoji = EXTENDED_SPECIES_EMOJIS.get(sp_clean.lower(), DEFAULT_ANIMAL_EMOJI)
    return {
        "name": name or sp_clean,
        "species": sp_clean,
        "trait": DEFAULT_ANIMAL_TRAIT,
        "emoji": emoji,
    }

"""Unit tests for species registry and Cypher normalizer."""

from zoogen.core.species import lookup_species_defaults
from zoogen.core.normalizer import normalize_cypher


def test_canonical_species_defaults():
    # Milo / Monkey
    milo_data = lookup_species_defaults("Monkey")
    assert milo_data["name"] == "Milo"
    assert milo_data["trait"] == "climber"
    assert milo_data["emoji"] == "🐒"

    # Inky by name
    inky_data = lookup_species_defaults(name="Inky")
    assert inky_data["species"] == "Octopus"
    assert inky_data["trait"] == "aquatic"
    assert inky_data["emoji"] == "🐙"


def test_novel_animals_support():
    # Dog
    dog_data = lookup_species_defaults(species="Dog", name="Rex")
    assert dog_data["name"] == "Rex"
    assert dog_data["species"] == "Dog"
    assert dog_data["trait"] == "standard"
    assert dog_data["emoji"] == "🐕"

    # Novel unknown species
    alien_data = lookup_species_defaults(species="Xenomorph")
    assert alien_data["name"] == "Xenomorph"
    assert alien_data["trait"] == "standard"
    assert alien_data["emoji"] == "🐾"


def test_normalize_cypher_repairs_sparse_nodes():
    sparse_cypher = """MATCH (n) DETACH DELETE n;
CREATE
  (m:Animal {species: 'Monkey'}),
  (d:Animal {species: 'Dog', name: 'Buster'}),
  (z1:Zone {name: 'Service Exit'}),
  (z2:Zone {name: 'Lobby'}),
  (k:Item {name: 'Keycard'}),
  (z2)-[:CONNECTS_TO {lockType: 'keycard'}]->(z1);
"""
    normalized = normalize_cypher(sparse_cypher)

    # Monkey filled
    assert "name: 'Milo'" in normalized
    assert "trait: 'climber'" in normalized
    assert "emoji: '🐒'" in normalized
    assert "escaped: false" in normalized

    # Dog filled
    assert "name: 'Buster'" in normalized
    assert "trait: 'standard'" in normalized
    assert "emoji: '🐕'" in normalized

    # Exit zone filled
    assert "isExit: true" in normalized
    assert "emoji: '🚪'" in normalized

    # Keycard filled
    assert "emoji: '🪪'" in normalized

    # Locked flag filled
    assert "locked: true" in normalized

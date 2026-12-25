"""4. aşama: akor tanıma. Etiketler Harte biçimindedir ("C:maj", "A:min7", "N")."""

NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

# Harte niteliği → akor sembolü eki (music21 ChordSymbol ve okunabilir gösterim için)
QUALITY_SUFFIX = {
    "maj": "", "min": "m", "7": "7", "min7": "m7", "maj7": "maj7",
    "dim": "dim", "aug": "+", "sus4": "sus4", "sus2": "sus2",
}


def chord_symbol(label: str) -> str | None:
    """"A:min7" → "Am7"; "N" (akor yok) → None."""
    if not label or label == "N":
        return None
    root, _, quality = label.partition(":")
    return root + QUALITY_SUFFIX.get(quality or "maj", "")

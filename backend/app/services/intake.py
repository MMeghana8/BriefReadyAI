import re
import unicodedata
from app.schemas.analysis import IntakeMetadata, OutputLanguage


def detect_script_language(text: str) -> str:
    """Detect primary language/script using Unicode block counts."""
    counts = {
        "Kannada": 0,   # U+0C80..U+0CFF
        "Telugu": 0,    # U+0C00..U+0C7F
        "Hindi": 0,     # U+0900..U+097F (Devanagari)
        "English": 0,   # ASCII letters
    }
    for ch in text:
        cp = ord(ch)
        if 0x0C80 <= cp <= 0x0CFF:
            counts["Kannada"] += 1
        elif 0x0C00 <= cp <= 0x0C7F:
            counts["Telugu"] += 1
        elif 0x0900 <= cp <= 0x097F:
            counts["Hindi"] += 1
        elif ("a" <= ch <= "z") or ("A" <= ch <= "Z"):
            counts["English"] += 1

    non_latin = {k: v for k, v in counts.items() if k != "English" and v > 0}
    if non_latin:
        top_non_latin = max(non_latin, key=non_latin.get)
        if counts[top_non_latin] >= 3 and counts[top_non_latin] >= counts["English"] * 0.25:
            return top_non_latin
    if counts["English"] > 0:
        return "English"
    return "Unknown"


def process_intake(raw_request: str, output_language: OutputLanguage) -> IntakeMetadata:
    """
    Stage 1: Intake Processor.
    Preserves exact original_text for deterministic evidence verification while
    preparing normalized text and metadata for downstream stages.
    """
    original_text = unicodedata.normalize("NFC", raw_request)
    # Remove irrelevant trailing/leading line whitespace and collapse excessive blank lines
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in original_text.splitlines()]
    normalized_text = "\n".join(line for line in lines if line).strip()

    words = [w for w in re.split(r"\s+", original_text.strip()) if w]
    detected_language = detect_script_language(original_text)

    multilingual_notice = None
    if output_language != OutputLanguage.ENGLISH or (
        detected_language not in ("English", "Unknown")
    ):
        multilingual_notice = (
            f"Detected input script: {detected_language}. Output language: {output_language.value}. "
            "All original evidence quotations remain strictly verbatim in the source language and are "
            "verified deterministically against the original input text, never translated text."
        )

    return IntakeMetadata(
        original_text=original_text,
        normalized_text=normalized_text,
        detected_language=detected_language,
        output_language=output_language,
        word_count=len(words),
        char_count=len(original_text),
        multilingual_notice=multilingual_notice,
    )

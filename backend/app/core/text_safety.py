from __future__ import annotations

import re

MOJIBAKE_MARKERS = ("锟斤拷", "盲", "氓", "莽", "猫", "聽", "聶", "聙", "忙聵炉")
LATIN1_MOJIBAKE_MARKERS = ("Ã", "Â", "ä", "å", "æ", "ç", "è", "é", "ï¼", "ã")


def looks_like_mojibake(text: str | None) -> bool:
    if not text:
        return False
    replacement_count = text.count("�") + text.count("\\ufffd")
    legacy_score = sum(text.count(marker) for marker in MOJIBAKE_MARKERS)
    latin1_score = sum(text.count(marker) for marker in LATIN1_MOJIBAKE_MARKERS)
    legacy_variety = sum(1 for marker in MOJIBAKE_MARKERS if marker in text)
    latin1_variety = sum(1 for marker in LATIN1_MOJIBAKE_MARKERS if marker in text)
    return (
        replacement_count >= 3
        or legacy_score >= 8
        or latin1_score >= 8
        or legacy_variety >= 4
        or latin1_variety >= 4
    )


def strip_mojibake_fragments(text: str | None) -> str:
    if not text:
        return ""
    cleaned = str(text)
    cleaned = re.sub(r"[\ufffd�]+", " ", cleaned)
    cleaned = re.sub(r"\?{3,}", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned

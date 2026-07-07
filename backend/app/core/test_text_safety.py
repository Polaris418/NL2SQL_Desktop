from __future__ import annotations

from app.core.text_safety import looks_like_mojibake, strip_mojibake_fragments


def test_detects_replacement_character_mojibake():
    assert looks_like_mojibake("���������� root ������")


def test_detects_legacy_chinese_mojibake():
    assert looks_like_mojibake("盲陆聽忙聵炉莽鲁禄莽禄聼莽職聞")


def test_detects_utf8_read_as_latin1_mojibake():
    assert looks_like_mojibake("ä½ æ¯ NL2SQL Desktop ç AI å©æ")


def test_allows_normal_chinese_text():
    assert not looks_like_mojibake("你是 NL2SQL Desktop 的 AI 助手。")


def test_strip_mojibake_fragments_removes_unreadable_noise():
    assert strip_mojibake_fragments("host 127.0.0.1 ���� port 5432 ???") == "host 127.0.0.1 port 5432"

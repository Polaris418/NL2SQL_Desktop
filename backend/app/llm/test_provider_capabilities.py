from __future__ import annotations

from app.llm.provider_capabilities import (
    apply_thinking_parameter,
    capabilities_for_protocol,
    is_unsupported_thinking_error,
    remove_thinking_parameter,
    should_probe_thinking_parameter,
)


def test_openai_protocol_probes_thinking_parameter():
    assert should_probe_thinking_parameter("openai")
    assert not should_probe_thinking_parameter("anthropic")


def test_capabilities_are_protocol_driven():
    openai_caps = capabilities_for_protocol("openai")
    anthropic_caps = capabilities_for_protocol("anthropic")

    assert openai_caps.chat
    assert openai_caps.stream
    assert openai_caps.thinking
    assert not anthropic_caps.thinking


def test_apply_thinking_parameter_only_for_openai_compatible_protocol():
    payload = {"model": "m", "messages": []}

    assert apply_thinking_parameter(payload, protocol="openai", enabled=True)["thinking"] == {"type": "enabled"}
    assert "thinking" not in apply_thinking_parameter(payload, protocol="anthropic", enabled=True)
    assert "thinking" not in payload


def test_remove_thinking_parameter_keeps_original_payload_unchanged():
    payload = {"model": "m", "thinking": {"type": "enabled"}}

    updated = remove_thinking_parameter(payload)

    assert "thinking" not in updated
    assert "thinking" in payload


def test_unsupported_thinking_error_detection_requires_thinking_marker():
    assert is_unsupported_thinking_error(ValueError("Unsupported parameter: thinking"))
    assert is_unsupported_thinking_error(ValueError("unknown field `thinking`"))
    assert not is_unsupported_thinking_error(ValueError("Unsupported parameter: temperature"))

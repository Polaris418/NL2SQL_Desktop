from __future__ import annotations

import asyncio
import json

from app.llm.client import LLMClient


class DummySettings:
    llm_timeout_seconds = 5
    llm_max_retries = 0
    llm_cache_ttl_seconds = 60
    llm_provider = "custom"
    llm_model = "mimo-chat"
    llm_api_key = "test-key"
    llm_base_url = "https://api.mimo.example/v1"


def test_mimo_profile_sends_enabled_thinking_parameter():
    client = LLMClient(DummySettings())
    client.configure(
        provider="custom",
        model="mimo-chat",
        api_key="test-key",
        base_url="https://api.mimo.example/v1",
        thinking_enabled=True,
    )
    captured: dict[str, object] = {}

    def fake_read(request):
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        return json.dumps({"choices": [{"message": {"content": "OK"}}]})

    client._read = fake_read

    result = asyncio.run(client._openai_compatible_chat("system", "user"))

    assert result == "OK"
    assert captured["payload"]["thinking"] == {"type": "enabled"}


def test_custom_openai_compatible_profile_can_probe_thinking_parameter():
    client = LLMClient(DummySettings())
    client.configure(
        provider="custom",
        model="reasoning-model",
        api_key="test-key",
        base_url="https://llm.example/v1",
        thinking_enabled=True,
    )
    captured: dict[str, object] = {}

    def fake_read(request):
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        return json.dumps({"choices": [{"message": {"content": "OK"}}]})

    client._read = fake_read

    result = asyncio.run(client._openai_compatible_chat("system", "user"))

    assert result == "OK"
    assert captured["payload"]["thinking"] == {"type": "enabled"}


def test_openai_compatible_profile_retries_without_thinking_when_unsupported():
    client = LLMClient(DummySettings())
    client.configure(
        provider="custom",
        model="plain-model",
        api_key="test-key",
        base_url="https://llm.example/v1",
        thinking_enabled=True,
    )
    captured: list[dict[str, object]] = []

    def fake_read(request):
        payload = json.loads(request.data.decode("utf-8"))
        captured.append(payload)
        if "thinking" in payload:
            raise ValueError("Unsupported parameter: thinking")
        return json.dumps({"choices": [{"message": {"content": "OK"}}]})

    client._read = fake_read

    result = asyncio.run(client._openai_compatible_chat("system", "user"))

    assert result == "OK"
    assert captured[0]["thinking"] == {"type": "enabled"}
    assert "thinking" not in captured[1]


def test_openai_compatible_profile_sends_disabled_thinking_when_switch_is_off():
    client = LLMClient(DummySettings())
    client.configure(
        provider="custom",
        model="reasoning-model",
        api_key="test-key",
        base_url="https://llm.example/v1",
        thinking_enabled=False,
    )
    captured: dict[str, object] = {}

    def fake_read(request):
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        return json.dumps({"choices": [{"message": {"content": "OK"}}]})

    client._read = fake_read

    result = asyncio.run(client._openai_compatible_chat("system", "user"))

    assert result == "OK"
    assert captured["payload"]["thinking"] == {"type": "disabled"}

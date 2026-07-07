from __future__ import annotations

from app.api.ai_assistant import AssistantConfig, _assistant_llm_client
from app.llm.client import LLMClient


class DummySettings:
    llm_timeout_seconds = 5
    llm_max_retries = 0
    llm_cache_ttl_seconds = 60
    llm_provider = "openai"
    llm_model = "fallback-model"
    llm_api_key = "fallback-key"
    llm_base_url = "https://fallback.example/v1"


def test_assistant_llm_client_uses_independent_model_and_thinking():
    fallback = LLMClient(DummySettings())
    config = AssistantConfig(
        provider="custom",
        api_key="assistant-key",
        api_base="https://assistant.example/v1",
        model="assistant-model",
        thinking_enabled=True,
    )

    client = _assistant_llm_client(config, fallback)

    assert client is not fallback
    assert client.provider == "custom"
    assert client.model == "assistant-model"
    assert client.api_key == "assistant-key"
    assert client.base_url == "https://assistant.example/v1"
    assert client.thinking_enabled is True
    assert fallback.model == "fallback-model"
    assert fallback.thinking_enabled is False


def test_assistant_llm_client_falls_back_without_api_key():
    fallback = LLMClient(DummySettings())
    config = AssistantConfig(
        provider="openai",
        api_key="",
        model="assistant-model",
        thinking_enabled=True,
    )

    assert _assistant_llm_client(config, fallback) is fallback

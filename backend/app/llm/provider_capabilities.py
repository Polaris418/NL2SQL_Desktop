from __future__ import annotations

from typing import Any

from app.schemas.llm import ProviderCapabilities


UNSUPPORTED_THINKING_MARKERS = (
    "unsupported",
    "unknown",
    "unrecognized",
    "invalid",
    "not support",
    "not supported",
    "extra",
    "unexpected",
)


def should_probe_thinking_parameter(protocol: str) -> bool:
    return protocol == "openai"


def capabilities_for_protocol(protocol: str, *, local: bool = False) -> ProviderCapabilities:
    if protocol == "anthropic":
        return ProviderCapabilities(chat=True, stream=True, thinking=False, local=local)
    if protocol == "openai":
        return ProviderCapabilities(chat=True, stream=True, thinking=True, local=local)
    return ProviderCapabilities(chat=True, stream=True, thinking=False, local=local)


def apply_thinking_parameter(payload: dict[str, Any], *, protocol: str, enabled: bool) -> dict[str, Any]:
    if not should_probe_thinking_parameter(protocol):
        return payload
    updated = dict(payload)
    updated["thinking"] = {"type": "enabled" if enabled else "disabled"}
    return updated


def is_unsupported_thinking_error(exc: Exception) -> bool:
    message = str(exc).lower()
    return "thinking" in message and any(marker in message for marker in UNSUPPORTED_THINKING_MARKERS)


def remove_thinking_parameter(payload: dict[str, Any]) -> dict[str, Any]:
    updated = dict(payload)
    updated.pop("thinking", None)
    return updated

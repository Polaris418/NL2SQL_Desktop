from __future__ import annotations

from enum import Enum

from .base import SchemaModel
from .pydantic_compat import Field


class EmbeddingProvider(str, Enum):
    OPENAI = "openai"
    NVIDIA = "nvidia"
    SILICONFLOW = "siliconflow"
    OLLAMA = "ollama"
    CUSTOM = "custom"
    LOCAL = "local"
    FALLBACK = "fallback"


class ProviderCapabilities(SchemaModel):
    chat: bool = False
    stream: bool = False
    thinking: bool = False
    embedding: bool = True
    rerank: bool = False
    local: bool = False


class EmbeddingProviderOption(SchemaModel):
    id: EmbeddingProvider
    label: str
    description: str
    default_model: str
    default_base_url: str | None = None
    api_key_required: bool = True
    protocol: str = "openai"
    capabilities: ProviderCapabilities = Field(default_factory=ProviderCapabilities)


class EmbeddingProfileUpsert(SchemaModel):
    id: str | None = None
    display_name: str = Field(min_length=1)
    provider: EmbeddingProvider
    model: str = Field(min_length=1)
    api_key: str | None = None
    base_url: str | None = None
    dimensions: int | None = Field(default=None, ge=1, le=8192)
    timeout_seconds: float | None = Field(default=15.0, ge=0.5, le=120.0)


class EmbeddingRoutingUpdate(SchemaModel):
    active_profile_id: str | None = None


class EmbeddingProfileResponse(SchemaModel):
    id: str
    display_name: str
    provider: EmbeddingProvider
    model: str
    base_url: str | None = None
    dimensions: int | None = None
    timeout_seconds: float | None = None
    has_api_key: bool = False
    api_key_masked: str | None = None
    updated_at: str | None = None


class EmbeddingSettingsResponse(SchemaModel):
    active_profile_id: str | None = None
    active_backend: str
    profiles: list[EmbeddingProfileResponse] = Field(default_factory=list)
    providers: list[EmbeddingProviderOption] = Field(default_factory=list)
    requires_reindex: bool = False


class EmbeddingTestResult(SchemaModel):
    success: bool
    provider: EmbeddingProvider
    model: str
    dimensions: int | None = None
    latency_ms: float = 0.0
    message: str

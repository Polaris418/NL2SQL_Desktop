from __future__ import annotations

from app.db.repositories.embedding_repo import StoredEmbeddingProfile
from app.rag.embedding import (
    DeterministicHashEmbedding,
    EmbeddingConfig,
    EmbeddingModel,
    OpenAICompatibleEmbedding,
    SentenceTransformerEmbedding,
    create_embedding_model,
)


def default_embedding_provider_options():
    from app.schemas.embedding import EmbeddingProvider, EmbeddingProviderOption, ProviderCapabilities

    remote_embedding = ProviderCapabilities(embedding=True)
    local_embedding = ProviderCapabilities(embedding=True, local=True)

    return [
        EmbeddingProviderOption(
            id=EmbeddingProvider.OPENAI,
            label="OpenAI",
            description="OpenAI embeddings API.",
            default_model="text-embedding-3-small",
            default_base_url="https://api.openai.com/v1",
            capabilities=remote_embedding,
        ),
        EmbeddingProviderOption(
            id=EmbeddingProvider.NVIDIA,
            label="NVIDIA NIM",
            description="NVIDIA OpenAI-compatible embeddings endpoint.",
            default_model="nvidia/nv-embedqa-e5-v5",
            default_base_url="https://integrate.api.nvidia.com/v1",
            capabilities=remote_embedding,
        ),
        EmbeddingProviderOption(
            id=EmbeddingProvider.SILICONFLOW,
            label="SiliconFlow",
            description="SiliconFlow OpenAI-compatible embeddings endpoint, suitable for BAAI/bge-m3.",
            default_model="BAAI/bge-m3",
            default_base_url="https://api.siliconflow.cn/v1",
            capabilities=remote_embedding,
        ),
        EmbeddingProviderOption(
            id=EmbeddingProvider.OLLAMA,
            label="Ollama",
            description="Local Ollama OpenAI-compatible embeddings endpoint.",
            default_model="nomic-embed-text",
            default_base_url="http://localhost:11434/v1",
            api_key_required=False,
            capabilities=local_embedding,
        ),
        EmbeddingProviderOption(
            id=EmbeddingProvider.CUSTOM,
            label="Custom",
            description="Custom OpenAI-compatible embedding provider.",
            default_model="embedding-model",
            default_base_url="https://your-endpoint/v1",
            api_key_required=False,
            capabilities=remote_embedding,
        ),
        EmbeddingProviderOption(
            id=EmbeddingProvider.LOCAL,
            label="Local sentence-transformers",
            description="Local sentence-transformers model.",
            default_model="paraphrase-multilingual-MiniLM-L12-v2",
            api_key_required=False,
            protocol="local",
            capabilities=local_embedding,
        ),
        EmbeddingProviderOption(
            id=EmbeddingProvider.FALLBACK,
            label="Deterministic fallback",
            description="Offline deterministic hash embedding fallback.",
            default_model="deterministic-hash-fallback",
            api_key_required=False,
            protocol="fallback",
            capabilities=local_embedding,
        ),
    ]


def provider_requires_api_key(provider: str) -> bool:
    return provider not in {"ollama", "custom", "local", "fallback"}


def default_base_url(provider: str) -> str | None:
    for option in default_embedding_provider_options():
        if getattr(option.id, "value", option.id) == provider:
            return option.default_base_url
    return None


def create_embedding_model_from_profile(
    profile: StoredEmbeddingProfile | None,
    *,
    fallback_config: EmbeddingConfig | None = None,
    allow_fallback: bool = True,
) -> EmbeddingModel:
    if profile is None:
        return create_embedding_model(fallback_config, allow_fallback=allow_fallback)

    provider = profile.provider
    config = EmbeddingConfig(
        provider=provider,
        model_name=profile.model,
        timeout=float(profile.timeout_seconds or (fallback_config.timeout if fallback_config else 15.0)),
        dimensions=int(profile.dimensions or (fallback_config.dimensions if fallback_config else 384)),
    )
    if provider in {"openai", "nvidia", "siliconflow", "ollama", "custom"}:
        return OpenAICompatibleEmbedding(
            config,
            base_url=profile.base_url or default_base_url(provider) or "",
            api_key=profile.api_key,
        )
    if provider == "local":
        return SentenceTransformerEmbedding(config)
    if provider == "fallback":
        return DeterministicHashEmbedding(config)
    return create_embedding_model(config, allow_fallback=allow_fallback)

from __future__ import annotations

from dataclasses import dataclass
from uuid import uuid4

from app.db.repositories.base import RepositoryBase
from app.db.security import PasswordCipher
from app.schemas.embedding import EmbeddingProvider


@dataclass(slots=True)
class StoredEmbeddingProfile:
    id: str
    display_name: str
    provider: str
    model: str
    base_url: str | None
    api_key: str | None
    dimensions: int | None
    timeout_seconds: float | None
    updated_at: str | None = None


@dataclass(slots=True)
class StoredEmbeddingRouting:
    active_profile_id: str | None


class EmbeddingSettingsRepository(RepositoryBase):
    def __init__(self, metadata_db, cipher: PasswordCipher | None = None):
        super().__init__(metadata_db)
        self.cipher = cipher or PasswordCipher.from_env()

    def list_profiles(self) -> list[StoredEmbeddingProfile]:
        rows = self.fetch_all("SELECT * FROM embedding_settings ORDER BY updated_at DESC, id ASC")
        return [self._row_to_profile(row) for row in rows]

    def get_profile(self, profile_id: str) -> StoredEmbeddingProfile | None:
        row = self.fetch_one("SELECT * FROM embedding_settings WHERE id = ?", (profile_id,))
        return self._row_to_profile(row) if row else None

    def get_active_profile(self) -> StoredEmbeddingProfile | None:
        routing = self.get_routing()
        if routing.active_profile_id:
            profile = self.get_profile(routing.active_profile_id)
            if profile is not None:
                return profile
        profiles = self.list_profiles()
        return profiles[0] if profiles else None

    def save_profile(
        self,
        *,
        profile_id: str | None = None,
        display_name: str,
        provider: str | EmbeddingProvider,
        model: str,
        base_url: str | None,
        api_key: str | None,
        dimensions: int | None,
        timeout_seconds: float | None,
    ) -> StoredEmbeddingProfile:
        provider_value = getattr(provider, "value", provider)
        encrypted_key = self.cipher.encrypt(api_key)
        target_id = profile_id or f"embedding_{uuid4().hex[:10]}"
        with self.metadata_db.connect() as conn:
            conn.execute(
                """
                INSERT INTO embedding_settings (
                    id, display_name, provider, model, base_url, api_key_encrypted,
                    dimensions, timeout_seconds, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                    display_name = excluded.display_name,
                    provider = excluded.provider,
                    model = excluded.model,
                    base_url = excluded.base_url,
                    api_key_encrypted = excluded.api_key_encrypted,
                    dimensions = excluded.dimensions,
                    timeout_seconds = excluded.timeout_seconds,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (
                    target_id,
                    display_name,
                    provider_value,
                    model,
                    base_url,
                    encrypted_key,
                    dimensions,
                    timeout_seconds,
                ),
            )
            has_routing = conn.execute("SELECT 1 FROM embedding_routing WHERE id = 'default'").fetchone()
            if has_routing is None:
                conn.execute(
                    """
                    INSERT INTO embedding_routing (id, active_profile_id, updated_at)
                    VALUES ('default', ?, CURRENT_TIMESTAMP)
                    """,
                    (target_id,),
                )
        return StoredEmbeddingProfile(
            id=target_id,
            display_name=display_name,
            provider=str(provider_value),
            model=model,
            base_url=base_url,
            api_key=api_key,
            dimensions=dimensions,
            timeout_seconds=timeout_seconds,
        )

    def delete_profile(self, profile_id: str) -> None:
        with self.metadata_db.connect() as conn:
            conn.execute("DELETE FROM embedding_settings WHERE id = ?", (profile_id,))
            routing = conn.execute("SELECT active_profile_id FROM embedding_routing WHERE id = 'default'").fetchone()
            if routing and routing["active_profile_id"] == profile_id:
                conn.execute(
                    """
                    INSERT INTO embedding_routing (id, active_profile_id, updated_at)
                    VALUES ('default', NULL, CURRENT_TIMESTAMP)
                    ON CONFLICT(id) DO UPDATE SET
                        active_profile_id = excluded.active_profile_id,
                        updated_at = CURRENT_TIMESTAMP
                    """,
                )

    def get_routing(self) -> StoredEmbeddingRouting:
        row = self.fetch_one("SELECT active_profile_id FROM embedding_routing WHERE id = 'default'")
        if row is None:
            return StoredEmbeddingRouting(active_profile_id=None)
        return StoredEmbeddingRouting(active_profile_id=row.get("active_profile_id"))

    def save_routing(self, *, active_profile_id: str | None) -> StoredEmbeddingRouting:
        with self.metadata_db.connect() as conn:
            conn.execute(
                """
                INSERT INTO embedding_routing (id, active_profile_id, updated_at)
                VALUES ('default', ?, CURRENT_TIMESTAMP)
                ON CONFLICT(id) DO UPDATE SET
                    active_profile_id = excluded.active_profile_id,
                    updated_at = CURRENT_TIMESTAMP
                """,
                (active_profile_id,),
            )
        return StoredEmbeddingRouting(active_profile_id=active_profile_id)

    def _row_to_profile(self, row: dict) -> StoredEmbeddingProfile:
        return StoredEmbeddingProfile(
            id=row["id"],
            display_name=row.get("display_name") or row["id"],
            provider=row["provider"],
            model=row["model"],
            base_url=row.get("base_url"),
            api_key=self.cipher.decrypt(row["api_key_encrypted"]) if row.get("api_key_encrypted") else None,
            dimensions=row.get("dimensions"),
            timeout_seconds=row.get("timeout_seconds"),
            updated_at=row.get("updated_at"),
        )

from __future__ import annotations

from app.db.metadata import MetadataDB
from app.db.repositories.rag_telemetry_repo import RAGTelemetryRepository
from app.schemas.rag import RAGTelemetryEventRecord


def test_list_events_returns_api_safe_payload(tmp_path):
    repo = RAGTelemetryRepository(MetadataDB(str(tmp_path / "metadata.sqlite3")))
    repo.add_event(
        query_id="rag_test",
        connection_id="metadata_mysql",
        retrieval_latency_ms=12.5,
        embedding_latency_ms=3.0,
        lexical_count=2,
        vector_count=1,
        cache_hit=False,
        used_fallback=False,
        error_type=None,
        failure_stage=None,
        selected_tables=["ai_provider_config"],
        payload={"retrieval_backend": "hybrid-local+vector-store"},
    )

    events = repo.list_events(limit=1)

    assert len(events) == 1
    assert events[0]["selected_tables"] == ["ai_provider_config"]
    assert events[0]["payload"] == {"retrieval_backend": "hybrid-local+vector-store"}
    assert "selected_tables_json" not in events[0]
    assert "payload_json" not in events[0]
    RAGTelemetryEventRecord(**events[0])

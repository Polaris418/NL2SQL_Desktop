from __future__ import annotations

from app.db.metadata import MetadataDB
from app.db.repositories.history_repo import QueryHistoryRepository
from app.schemas.query import QueryResult, QueryStatus


def test_query_history_save_sets_query_id_and_accepts_feedback(tmp_path):
    repo = QueryHistoryRepository(MetadataDB(str(tmp_path / "metadata.sqlite3")))
    result = QueryResult(
        question="统计用户数",
        rewritten_query="统计用户数",
        retrieved_tables=[],
        sql="SELECT COUNT(*) FROM users",
        status=QueryStatus.SUCCESS,
    )

    query_id = repo.save_query_result("conn_1", result)
    feedback = repo.save_feedback(query_id=query_id, rating="up", comment="SQL 足够短")

    assert result.query_id == query_id
    assert feedback.query_history_id == query_id
    assert feedback.rating == "up"
    assert repo.get_feedback(query_id)[0].comment == "SQL 足够短"

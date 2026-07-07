from __future__ import annotations

from app.agent.utils import detect_database_mismatch, extract_sql_table_references
from app.schemas.connection import TableSchema


def test_lateral_join_is_not_treated_as_a_table_reference():
    sql = """
    SELECT u.id, cr.id AS latest_run_id
    FROM users u
    LEFT JOIN LATERAL (
        SELECT id, initiated_by, created_at
        FROM content_runs
        WHERE initiated_by = u.id
        ORDER BY created_at DESC
        LIMIT 1
    ) cr ON true
    """

    assert extract_sql_table_references(sql) == ["users", "content_runs"]


def test_lateral_join_does_not_trigger_database_mismatch():
    sql = """
    SELECT u.id, cr.id AS latest_run_id
    FROM users u
    LEFT JOIN LATERAL (
        SELECT id, initiated_by, created_at
        FROM content_runs
        WHERE initiated_by = u.id
        ORDER BY created_at DESC
        LIMIT 1
    ) cr ON true
    """
    tables = [TableSchema(name="users"), TableSchema(name="content_runs")]

    mismatch, message = detect_database_mismatch(question="查询 users 及其最近一次使用记录", schema_tables=tables, sql=sql)

    assert not mismatch
    assert message is None

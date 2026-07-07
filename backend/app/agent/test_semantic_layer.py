from __future__ import annotations

from app.agent.semantic_layer import (
    infer_semantic_hint,
    latest_record_sql_is_too_aggregated,
)
from app.schemas.connection import TableSchema


def test_usage_record_defaults_to_content_runs_when_available():
    hint = infer_semantic_hint(
        "查询 users 及其最近一次使用记录",
        "用户 最近一次 使用记录",
        [TableSchema(name="users"), TableSchema(name="content_runs"), TableSchema(name="user_sessions")],
    )

    assert hint.assumption == "按 content_runs.initiated_by = users.id 理解“用户使用记录/运行记录”。"
    assert "content_runs" in (hint.preferred_tables or [])
    assert any("Latest-record rule" in rule for rule in hint.prompt_rules or [])


def test_tool_usage_record_prefers_tool_calls():
    hint = infer_semantic_hint(
        "查询最近一次工具调用记录",
        "",
        [TableSchema(name="content_runs"), TableSchema(name="tool_calls")],
    )

    assert hint.assumption == "按 tool_calls 理解“工具使用/调用记录”。"
    assert hint.preferred_tables == ["tool_calls"]


def test_latest_record_guard_rejects_timestamp_only_aggregate():
    sql = """
    SELECT u.id, last_run.last_activity_at
    FROM users u
    LEFT JOIN LATERAL (
      SELECT MAX(cr.created_at) AS last_activity_at
      FROM content_runs cr
      WHERE cr.initiated_by = u.id
    ) last_run ON true
    """

    assert latest_record_sql_is_too_aggregated(sql, "查询 users 及其最近一次使用记录")


def test_latest_time_question_allows_timestamp_aggregate():
    sql = "SELECT u.id, MAX(cr.created_at) AS last_activity_at FROM users u JOIN content_runs cr ON cr.initiated_by = u.id GROUP BY u.id"

    assert not latest_record_sql_is_too_aggregated(sql, "查询 users 最近一次使用时间")

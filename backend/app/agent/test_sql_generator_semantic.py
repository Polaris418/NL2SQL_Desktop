from __future__ import annotations

import asyncio

from app.agent.sql_generator import SQLGenerator
from app.schemas.connection import ColumnInfo, TableSchema


class FakeLLMClient:
    def __init__(self):
        self.last_cache_hit = False
        self.calls: list[str] = []

    async def chat(self, _system_prompt: str, user_prompt: str) -> tuple[str, float]:
        self.calls.append(user_prompt)
        if len(self.calls) == 1:
            return (
                """
                SELECT u.id, last_run.last_activity_at
                FROM users u
                LEFT JOIN LATERAL (
                  SELECT MAX(cr.created_at) AS last_activity_at
                  FROM content_runs cr
                  WHERE cr.initiated_by = u.id
                ) last_run ON true
                """,
                10.0,
            )
        return (
            """
            SELECT u.id, u.email, cr.id AS latest_run_id, cr.run_type, cr.status, cr.created_at AS last_activity_at
            FROM users u
            LEFT JOIN LATERAL (
              SELECT id, run_type, status, created_at
              FROM content_runs cr
              WHERE cr.initiated_by = u.id
              ORDER BY cr.created_at DESC
              LIMIT 1
            ) cr ON true
            """,
            12.0,
        )


def test_latest_record_sql_is_repaired_when_model_returns_timestamp_only_aggregate():
    schema = [
        TableSchema(name="users", columns=[ColumnInfo(name="id", type="UUID"), ColumnInfo(name="email", type="VARCHAR")]),
        TableSchema(
            name="content_runs",
            columns=[
                ColumnInfo(name="id", type="UUID"),
                ColumnInfo(name="initiated_by", type="UUID", is_foreign_key=True),
                ColumnInfo(name="run_type", type="VARCHAR"),
                ColumnInfo(name="status", type="VARCHAR"),
                ColumnInfo(name="created_at", type="TIMESTAMP"),
            ],
        ),
    ]
    llm = FakeLLMClient()
    generator = SQLGenerator(llm)

    sql, latency = asyncio.run(
        generator.generate(
            "查询 users 及其最近一次使用记录",
            "用户 最近一次 使用记录",
            schema,
            "postgresql",
        )
    )

    assert latency == 22.0
    assert len(llm.calls) == 2
    assert "Semantic Assumption: 按 content_runs.initiated_by = users.id 理解" in llm.calls[0]
    assert "MAX(" not in sql.upper()
    assert "latest_run_id" in sql
    assert generator.last_semantic_assumption == "按 content_runs.initiated_by = users.id 理解“用户使用记录/运行记录”。"

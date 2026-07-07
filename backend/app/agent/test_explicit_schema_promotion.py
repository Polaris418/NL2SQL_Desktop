from __future__ import annotations

from app.agent.nl2sql_agent import promote_explicit_schema_tables
from app.schemas.connection import ColumnInfo, TableSchema


def test_promotes_table_when_question_contains_explicit_table_name_and_comment():
    ai_provider = TableSchema(
        name="ai_provider_config",
        comment="AI提供商配置表",
        columns=[ColumnInfo(name="id", type="bigint")],
    )
    tool = TableSchema(
        name="t_tool",
        comment="工具表",
        columns=[ColumnInfo(name="id", type="bigint")],
    )

    tables = promote_explicit_schema_tables(
        "统计 ai_provider_config（AI提供商配置表）的总记录数",
        "统计AI提供商配置表的总记录数",
        [tool],
        [ai_provider, tool],
    )

    assert [table.name for table in tables] == ["ai_provider_config", "t_tool"]

from __future__ import annotations

import pytest

from app.agent.sql_generator import SQLGenerator
from app.rag.fewshot_integration import FewShotIntegration
from app.schemas.connection import ColumnInfo, TableSchema


class FakeLLMClient:
    last_cache_hit = False

    def __init__(self, response: str):
        self.response = response

    async def chat(self, _system_prompt: str, _user_prompt: str) -> tuple[str, float]:
        return self.response, 0.0


def _tool_usage_schema() -> list[TableSchema]:
    return [
        TableSchema(
            name="t_tool_usage",
            comment="工具使用记录",
            columns=[
                ColumnInfo(name="id", type="bigint", is_primary_key=True),
                ColumnInfo(name="user_id", type="bigint", comment="用户ID"),
                ColumnInfo(name="created_at", type="datetime", comment="创建时间"),
                ColumnInfo(name="used_at", type="datetime", comment="使用时间"),
            ],
        ),
        TableSchema(
            name="t_user",
            comment="用户表",
            columns=[
                ColumnInfo(name="id", type="bigint", is_primary_key=True),
                ColumnInfo(name="username", type="varchar(128)", comment="用户名"),
            ],
        ),
    ]


def _ai_provider_schema() -> list[TableSchema]:
    return [
        TableSchema(
            name="ai_provider_config",
            comment="AI提供商配置表",
            columns=[
                ColumnInfo(name="id", type="bigint", is_primary_key=True),
                ColumnInfo(name="provider", type="varchar(64)", comment="提供商"),
                ColumnInfo(name="api_key", type="varchar(255)", comment="API密钥"),
                ColumnInfo(name="created_at", type="datetime", comment="创建时间"),
            ],
        ),
        TableSchema(
            name="t_tool",
            comment="工具表",
            columns=[
                ColumnInfo(name="id", type="bigint", is_primary_key=True),
                ColumnInfo(name="name", type="varchar(128)", comment="工具名称"),
            ],
        ),
    ]


@pytest.mark.asyncio
async def test_simple_count_query_does_not_append_limit_to_single_row_aggregate():
    generator = SQLGenerator(
        FakeLLMClient(
            "SELECT COUNT(DISTINCT user_id) AS active_user_count "
            "FROM t_tool_usage "
            "WHERE used_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)"
        )
    )

    sql, _latency = await generator.generate(
        "查询最近一周的活跃用户数量",
        "最近一周 活跃用户 数量",
        _tool_usage_schema(),
        "mysql",
    )

    normalized = sql.lower()
    assert "count(distinct user_id)" in normalized
    assert " limit " not in f" {normalized} "


@pytest.mark.asyncio
async def test_simple_table_count_prefers_explicit_table_comment_over_llm_table():
    generator = SQLGenerator(FakeLLMClient("SELECT COUNT(*) FROM t_tool"))

    sql, _latency = await generator.generate(
        "统计AI提供商配置表的总记录数",
        "AI提供商配置表 总记录数",
        _ai_provider_schema(),
        "mysql",
    )

    normalized = sql.lower()
    assert " from ai_provider_config" in normalized
    assert " from t_tool" not in normalized
    assert " limit " not in f" {normalized} "


@pytest.mark.asyncio
async def test_explicit_total_record_count_survives_noisy_rewrite_terms():
    generator = SQLGenerator(FakeLLMClient("SELECT * FROM email_audit_log LIMIT 1000"))
    schema = [
        TableSchema(
            name="email_audit_log",
            comment="邮件审计日志表",
            columns=[
                ColumnInfo(name="id", type="bigint", is_primary_key=True),
                ColumnInfo(name="created_at", type="datetime", comment="创建时间"),
            ],
        )
    ]

    sql, _latency = await generator.generate(
        "统计 email_audit_log（邮件审计日志表）的总记录数",
        "列出 email_audit_log 邮件审计日志表 的日志列表",
        schema,
        "mysql",
    )

    normalized = sql.lower()
    assert "count(*)" in normalized
    assert " from email_audit_log" in normalized
    assert "select *" not in normalized
    assert " limit " not in f" {normalized} "


@pytest.mark.asyncio
async def test_explicit_group_count_by_existing_column_simplifies_distinct_sql():
    generator = SQLGenerator(FakeLLMClient("SELECT DISTINCT provider_type FROM ai_provider_config WHERE deleted = 0 LIMIT 1000"))
    schema = [
        TableSchema(
            name="ai_provider_config",
            comment="AI提供商配置表",
            columns=[
                ColumnInfo(name="id", type="bigint", is_primary_key=True),
                ColumnInfo(name="provider_type", type="varchar(32)", comment="提供商类型"),
            ],
        )
    ]

    sql, _latency = await generator.generate(
        "按 provider_type 统计 ai_provider_config 的配置数量",
        "provider_type ai_provider_config 配置数量",
        schema,
        "mysql",
    )

    normalized = sql.lower()
    assert normalized.startswith("select provider_type, count(*)")
    assert " from ai_provider_config" in normalized
    assert " group by provider_type" in normalized
    assert "distinct" not in normalized
    assert " limit " not in f" {normalized} "


@pytest.mark.asyncio
async def test_simple_active_user_count_prefers_used_at_over_created_at():
    generator = SQLGenerator(
        FakeLLMClient(
            "SELECT u.id, u.username, COUNT(*) AS usage_count "
            "FROM t_tool_usage tu "
            "JOIN t_user u ON tu.user_id = u.id "
            "WHERE tu.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) "
            "GROUP BY u.id, u.username"
        )
    )

    sql, _latency = await generator.generate(
        "查询最近一周的活跃用户数量",
        "最近一周 活跃用户 数量",
        _tool_usage_schema(),
        "mysql",
    )

    normalized = sql.lower()
    assert "where used_at >= date_sub(now(), interval 7 day)" in normalized
    assert "created_at" not in normalized


@pytest.mark.asyncio
async def test_simple_active_user_count_simplifies_ranking_sql():
    generator = SQLGenerator(
        FakeLLMClient(
            "SELECT u.id, u.username, COUNT(*) AS usage_count "
            "FROM t_tool_usage tu "
            "JOIN t_user u ON tu.user_id = u.id "
            "WHERE tu.used_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) "
            "GROUP BY u.id, u.username "
            "ORDER BY usage_count DESC "
            "LIMIT 1000"
        )
    )

    sql, _latency = await generator.generate(
        "查询最近一周的活跃用户数量",
        "最近一周 活跃用户 数量",
        _tool_usage_schema(),
        "mysql",
    )

    normalized = sql.lower()
    assert normalized.startswith("select count(distinct user_id)")
    assert " from t_tool_usage " in f" {normalized} "
    assert "where used_at >= date_sub(now(), interval 7 day)" in normalized
    assert " join " not in f" {normalized} "
    assert " group by " not in f" {normalized} "
    assert " order by " not in f" {normalized} "
    assert " limit " not in f" {normalized} "


def test_simple_count_prompt_filters_ranking_few_shot_examples():
    few_shot = FewShotIntegration()
    few_shot.register_many(
        [
            {
                "id": "active-user-count",
                "question": "查询最近一周的活跃用户数量",
                "sql": (
                    "SELECT COUNT(DISTINCT user_id) AS active_user_count "
                    "FROM t_tool_usage WHERE used_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)"
                ),
                "db_types": ["mysql"],
                "priority": 10,
            },
            {
                "id": "active-user-ranking",
                "question": "查询最近一周的活跃用户排行",
                "sql": (
                    "SELECT u.id, u.username, COUNT(*) AS usage_count "
                    "FROM t_tool_usage tu JOIN t_user u ON tu.user_id = u.id "
                    "WHERE tu.used_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) "
                    "GROUP BY u.id, u.username ORDER BY usage_count DESC LIMIT 10"
                ),
                "db_types": ["mysql"],
                "priority": 12,
            },
        ]
    )
    generator = SQLGenerator(FakeLLMClient("SELECT 1"), few_shot_integration=few_shot)

    prompt = generator._build_prompt(
        "查询最近一周的活跃用户数量",
        "最近一周 活跃用户 数量",
        _tool_usage_schema(),
        "mysql",
    )

    assert "COUNT(DISTINCT user_id)" in prompt
    assert "JOIN t_user" not in prompt
    assert "GROUP BY u.id" not in prompt

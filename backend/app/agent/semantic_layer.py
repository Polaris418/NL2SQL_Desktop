from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Sequence

from app.agent.utils import table_name
from app.schemas.connection import TableSchema


@dataclass(slots=True)
class SemanticHint:
    assumption: str | None = None
    prompt_rules: list[str] | None = None
    preferred_tables: list[str] | None = None


def infer_semantic_hint(question: str, rewritten_query: str, schema_context: Sequence[TableSchema]) -> SemanticHint:
    text = f"{question} {rewritten_query}".lower()
    available = {table_name(table).lower(): table for table in schema_context}
    rules: list[str] = []
    preferred: list[str] = []
    assumption: str | None = None

    if _mentions_tool_usage(text) and "tool_calls" in available:
        preferred.append("tool_calls")
        assumption = "按 tool_calls 理解“工具使用/调用记录”。"
    elif _mentions_session_usage(text) and "user_sessions" in available:
        preferred.append("user_sessions")
        assumption = "按 user_sessions 理解“登录/会话/活跃记录”。"
    elif _mentions_audit_usage(text) and "audit_logs" in available:
        preferred.append("audit_logs")
        assumption = "按 audit_logs 理解“操作/审计记录”。"
    elif _mentions_usage_record(text) and "content_runs" in available and "users" in available:
        preferred.extend(["users", "content_runs"])
        assumption = "按 content_runs.initiated_by = users.id 理解“用户使用记录/运行记录”。"

    if asks_latest_full_record(question, rewritten_query):
        rules.append(
            "Latest-record rule: when the user asks for 最近一次/last/latest + 记录/record/detail, return fields from the latest row itself "
            "(for example id, status, type, created_at/started_at/finished_at). Do not answer with only MAX(timestamp) unless the user asks for 时间/time only."
        )

    if preferred:
        rules.append("Preferred semantic tables: " + ", ".join(preferred) + ".")

    return SemanticHint(assumption=assumption, prompt_rules=rules, preferred_tables=preferred)


def asks_latest_full_record(question: str, rewritten_query: str = "") -> bool:
    text = f"{question} {rewritten_query}".lower()
    latest_terms = ("最近一次", "最新一次", "最后一次", "latest", "last", "most recent")
    record_terms = ("记录", "明细", "详情", "record", "detail", "row")
    time_only_terms = ("时间", "日期", "time only", "timestamp only")
    return any(term in text for term in latest_terms) and any(term in text for term in record_terms) and not any(
        term in text for term in time_only_terms
    )


def latest_record_sql_is_too_aggregated(sql: str, question: str, rewritten_query: str = "") -> bool:
    if not asks_latest_full_record(question, rewritten_query):
        return False
    normalized = " ".join(sql.lower().split())
    if not re.search(r"\b(max|min)\s*\(", normalized):
        return False
    return not re.search(r"\blimit\s+1\b|\brow_number\s*\(", normalized)


def _mentions_usage_record(text: str) -> bool:
    return any(term in text for term in ("使用记录", "运行记录", "使用", "use record", "usage record", "run record"))


def _mentions_tool_usage(text: str) -> bool:
    return any(term in text for term in ("工具", "调用", "tool", "tool call"))


def _mentions_session_usage(text: str) -> bool:
    return any(term in text for term in ("登录", "会话", "在线", "活跃", "session", "login", "last_seen"))


def _mentions_audit_usage(text: str) -> bool:
    return any(term in text for term in ("审计", "操作日志", "audit", "operation log"))

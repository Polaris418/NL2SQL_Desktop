from __future__ import annotations

import re
from typing import Any

from app.llm.client import LLMClient
from app.prompts.few_shot_examples import EXAMPLES
from app.prompts.sql_generation import SYSTEM_PROMPT
from app.rag.context_packer import ContextPacker, PackedSchemaContext
from app.rag.fewshot_integration import FewShotExample
from app.rag.fewshot_integration import FewShotIntegration
from app.rag.multi_tenant import TenantScope
from app.rag.telemetry import ContextLimitTelemetryEvent, TelemetrySystem
from app.schemas.connection import TableSchema
from app.agent.utils import (
    best_table_match,
    detect_aggregate,
    detect_limit,
    detect_time_filter,
    guess_datetime_columns,
    guess_dimension_columns,
    guess_numeric_columns,
    table_name,
)
from app.agent.semantic_layer import infer_semantic_hint, latest_record_sql_is_too_aggregated


class SQLGenerator:
    def __init__(
        self,
        llm_client: LLMClient,
        default_limit: int = 1000,
        few_shot_integration: FewShotIntegration | None = None,
        context_max_tables: int = 8,
        context_max_columns_per_table: int = 6,
        context_max_relationship_clues: int = 6,
        context_max_chars: int = 7000,
        context_max_tokens: int = 1800,
        telemetry_system: TelemetrySystem | None = None,
    ):
        self.llm_client = llm_client
        self.default_limit = default_limit
        self.last_cache_hit = False
        self.telemetry_system = telemetry_system
        self.context_packer = ContextPacker(
            max_tables=context_max_tables,
            max_columns_per_table=context_max_columns_per_table,
            max_relationship_clues=context_max_relationship_clues,
            max_chars=context_max_chars,
            max_tokens=context_max_tokens,
        )
        self.few_shot_integration = few_shot_integration or FewShotIntegration()
        self.last_prompt: str | None = None
        self.last_schema_context_text: str | None = None
        self.last_schema_context_metadata: dict[str, Any] = {}
        self.last_few_shot_examples: list[dict[str, Any]] = []
        self.last_semantic_assumption: str | None = None

    async def generate(
        self,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
        db_type: str,
        *,
        packed_schema_context: str | None = None,
        retrieval_metadata: dict[str, Any] | None = None,
        schema_context_details: dict[str, Any] | None = None,
        few_shot_scope: TenantScope | dict[str, Any] | None = None,
        few_shot_domain: str | None = None,
    ) -> tuple[str, float]:
        prompt = self._build_prompt(
            question,
            rewritten_query,
            schema_context,
            db_type,
            packed_schema_context=packed_schema_context,
            retrieval_metadata=retrieval_metadata,
            schema_context_details=schema_context_details,
            few_shot_scope=few_shot_scope,
            few_shot_domain=few_shot_domain,
        )
        self.last_prompt = prompt
        sql, latency = await self.llm_client.chat(SYSTEM_PROMPT, prompt)
        self.last_cache_hit = getattr(self.llm_client, "last_cache_hit", False)
        sql = self._clean_sql(sql) if sql else self._fallback(question, rewritten_query, schema_context, db_type)
        if latest_record_sql_is_too_aggregated(sql, question, rewritten_query):
            repair_prompt = (
                f"{prompt}\n\n"
                "The SQL draft below is too aggregated for this question because it returns only MAX/MIN timestamp for a requested latest record/detail. "
                "Rewrite it to return the latest row details from the relevant record table. SQL draft:\n"
                f"{sql}\n\nSQL:"
            )
            repaired_sql, repair_latency = await self.llm_client.chat(SYSTEM_PROMPT, repair_prompt)
            latency += repair_latency
            repaired_sql = self._clean_sql(repaired_sql) if repaired_sql else ""
            if repaired_sql and not latest_record_sql_is_too_aggregated(repaired_sql, question, rewritten_query):
                sql = repaired_sql
        sql = self._simplify_for_group_count_intent(sql, question, rewritten_query, schema_context)
        sql = self._simplify_for_short_intent(sql, question, rewritten_query, schema_context, db_type)
        if self._should_append_limit(sql, question, rewritten_query):
            sql = sql.rstrip(";") + f" LIMIT {self.default_limit};"
        return sql, latency

    def _build_prompt(
        self,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
        db_type: str,
        *,
        packed_schema_context: str | None = None,
        retrieval_metadata: dict[str, Any] | None = None,
        schema_context_details: dict[str, Any] | None = None,
        few_shot_scope: TenantScope | dict[str, Any] | None = None,
        few_shot_domain: str | None = None,
    ) -> str:
        packed_context = self._pack_schema_context(
            question,
            schema_context,
            db_type=db_type,
            schema_context_details=schema_context_details,
        )
        if packed_context is not None:
            schema_text = packed_context.packed_text
            self.last_schema_context_metadata = dict(getattr(packed_context, "limiter_metadata", {}) or {})
            retrieval_metadata = None
        else:
            schema_text = packed_schema_context or self._render_fallback_schema(schema_context)
            self.last_schema_context_metadata = {}
        self.last_schema_context_text = schema_text
        available_tables = ", ".join(table_name(table) for table in schema_context) or "none"
        semantic_hint = infer_semantic_hint(question, rewritten_query, schema_context)
        self.last_semantic_assumption = semantic_hint.assumption
        retrieval_sections: list[str] = []
        metadata = retrieval_metadata or {}
        relationship_clues = list(metadata.get("relationship_clues") or [])
        if relationship_clues:
            relationship_lines = [
                f"- {clue.get('source_table')}.{clue.get('source_column')} -> {clue.get('target_table')}.{clue.get('target_column')}"
                for clue in relationship_clues[:8]
            ]
            retrieval_sections.append("Join Relationships:\n" + "\n".join(relationship_lines))
        column_annotations = metadata.get("column_annotations") or {}
        if isinstance(column_annotations, dict) and column_annotations:
            annotation_lines: list[str] = []
            for table_label, items in list(column_annotations.items())[:8]:
                columns = ", ".join(
                    str(item.get("column_name"))
                    for item in items[:5]
                    if item.get("column_name")
                )
                if columns:
                    annotation_lines.append(f"- {table_label}: {columns}")
            if annotation_lines:
                retrieval_sections.append("Relevant Columns:\n" + "\n".join(annotation_lines))
        retrieval_text = ("\n" + "\n\n".join(retrieval_sections)) if retrieval_sections else ""
        selected_examples = self.few_shot_integration.registry.select(
            scope=few_shot_scope,
            query=question,
            limit=8,
            db_type=db_type,
            business_domain=few_shot_domain,
        )
        if self._is_simple_count_question(question, rewritten_query):
            selected_examples = self._filter_simple_count_examples(selected_examples)[:4]
        else:
            selected_examples = selected_examples[:4]
        self.last_few_shot_examples = [example.to_dict() for example in selected_examples]
        dynamic_examples = "\n\n".join(
            example.to_prompt_block(index=index + 1)
            for index, example in enumerate(selected_examples)
        ).strip()
        example_text = dynamic_examples or "\n".join(EXAMPLES.get(db_type, []))
        prompt_parts = [
            f"DB Type: {db_type}",
            f"Dialect Rule: Use only {db_type} syntax and functions. Do not use tables that are not listed in the schema.",
            "Generation Rule: Prefer PK/FK columns, relationship hints, and annotated columns when joins or filters are needed.",
            (
                "Shortest SQL Rule: use the fewest tables, columns, joins, grouping, ordering, and limits needed to answer the question. "
                "Do not add display columns, joins, GROUP BY, ORDER BY, or LIMIT unless the user asks for detail rows, lists, rankings, top-N, or per-dimension breakdowns."
            ),
        ]
        if semantic_hint.assumption:
            prompt_parts.append(f"Semantic Assumption: {semantic_hint.assumption}")
        for rule in semantic_hint.prompt_rules or []:
            prompt_parts.append(f"Semantic Rule: {rule}")
        if self._is_simple_count_question(question, rewritten_query):
            prompt_parts.append(
                "Intent Hint: simple_count. Return one COUNT result only. Prefer COUNT(*) or COUNT(DISTINCT key). "
                "Do not use JOIN, GROUP BY, ORDER BY, or LIMIT for a single-count answer."
            )
        if packed_context is not None:
            prompt_parts.append(
                "Packing: optimized schema context with PK/FK and annotated columns; "
                f"tables={len(packed_context.tables)}, chars={packed_context.char_count}, truncated={packed_context.truncated}."
            )
            if packed_context.limit_reason:
                dropped_tables = ",".join(packed_context.dropped_tables[:5]) or "-"
                dropped_columns = ", ".join(
                    f"{table}:{'|'.join(columns[:5])}"
                    for table, columns in list(packed_context.dropped_columns.items())[:3]
                ) or "-"
                prompt_parts.append(
                    f"Packing Limit: {packed_context.limit_reason}; "
                    f"dropped_tables={dropped_tables}; "
                    f"dropped_columns={dropped_columns}."
                )
        prompt_parts.extend(
            [
                f"Available Tables: {available_tables}",
                f"Question: {question}",
                f"Keywords: {rewritten_query}",
                f"Schema:\n{schema_text}{retrieval_text}",
                "Examples:\n" + example_text,
            ]
        )
        return "\n".join(prompt_parts)

    def _pack_schema_context(
        self,
        question: str,
        schema_context: list[TableSchema],
        *,
        db_type: str,
        schema_context_details: dict[str, Any] | None,
    ) -> PackedSchemaContext | None:
        if not schema_context_details:
            return None
        details = schema_context_details or {}
        try:
            packed = self.context_packer.pack(
                question,
                schema_context,
                db_type=db_type,
                relationship_clues=list(details.get("relationship_clues") or []),
                column_annotations=dict(details.get("column_annotations") or {}),
                documents=details.get("documents"),
                max_tables=int(details.get("max_tables") or getattr(self.context_packer, "max_tables", 8)),
                max_columns_per_table=int(
                    details.get("max_columns_per_table") or getattr(self.context_packer, "max_columns_per_table", 6)
                ),
                max_relationship_clues=int(
                    details.get("max_relationship_clues") or getattr(self.context_packer, "max_relationship_clues", 6)
                ),
                max_chars=int(details.get("max_chars") or getattr(self.context_packer, "max_chars", 7000)),
                max_tokens=int(details.get("max_tokens") or getattr(self.context_packer, "max_tokens", 1800)),
            )
            self.last_schema_context_metadata = dict(getattr(packed, "limiter_metadata", {}) or {})
            self._record_context_limit_telemetry(packed, details)
            return packed
        except Exception:
            self.last_schema_context_metadata = {}
            return None

    def _record_context_limit_telemetry(
        self,
        packed_context: PackedSchemaContext | None,
        schema_context_details: dict[str, Any] | None,
    ) -> None:
        if self.telemetry_system is None or packed_context is None:
            return
        metadata = dict(getattr(packed_context, "limiter_metadata", {}) or {})
        if not metadata and not packed_context.truncated:
            return
        self.telemetry_system.record_context_limit(
            ContextLimitTelemetryEvent(
                query_id=str((schema_context_details or {}).get("query_id") or "") or None,
                connection_id=str((schema_context_details or {}).get("connection_id") or "") or None,
                limit_reason=str(metadata.get("limit_reason") or packed_context.limit_reason or "") or None,
                truncated=bool(metadata.get("truncated") or packed_context.truncated),
                budget=dict(metadata.get("budget") or packed_context.budget or {}),
                original_char_count=int(metadata.get("original_char_count") or 0),
                original_token_count=int(metadata.get("original_token_count") or 0),
                final_char_count=int(metadata.get("final_char_count") or packed_context.char_count or 0),
                final_token_count=int(metadata.get("final_token_count") or packed_context.token_count or 0),
                dropped_tables=list(metadata.get("dropped_tables") or packed_context.dropped_tables or []),
                dropped_columns={
                    str(key): list(value or [])
                    for key, value in dict(metadata.get("dropped_columns") or packed_context.dropped_columns or {}).items()
                },
                dropped_relationship_clues=[
                    dict(item) for item in list(metadata.get("dropped_relationship_clues") or packed_context.dropped_relationship_clues or [])
                ],
            )
        )

    @staticmethod
    def _render_fallback_schema(schema_context: list[TableSchema]) -> str:
        return "\n".join(
            f"Table: {table_name(table)}\nColumns: " + ", ".join(f"{column.name} {column.type}" for column in table.columns)
            for table in schema_context
        )

    def _fallback(self, question: str, rewritten_query: str, schema_context: list[TableSchema], db_type: str) -> str:
        if not schema_context:
            return f"SELECT 1 LIMIT {self.default_limit};"
        table = best_table_match(f"{question} {rewritten_query}", schema_context) or schema_context[0]
        table_id = table_name(table)
        limit = max(1, min(self.default_limit, detect_limit(question, self.default_limit)))
        aggregate = detect_aggregate(question) or detect_aggregate(rewritten_query)
        numeric_columns = guess_numeric_columns(table)
        datetime_columns = guess_datetime_columns(table)
        dimension_columns = guess_dimension_columns(table)
        metric_column = next(
            (
                column
                for column in numeric_columns
                if column.name.lower() not in {"id"} and not column.name.lower().endswith("_id")
            ),
            numeric_columns[0] if numeric_columns else None,
        )

        if aggregate == "count":
            if datetime_columns and detect_time_filter(question):
                group_column = datetime_columns[0].name
                return (
                    f"SELECT {self._date_expression(group_column, db_type)} AS day, COUNT(*) AS row_count "
                    f"FROM {table_id} GROUP BY 1 ORDER BY 1 LIMIT {limit};"
                )
            return f"SELECT COUNT(*) AS row_count FROM {table_id} LIMIT {limit};"

        if aggregate in {"sum", "avg", "max", "min"} and metric_column is not None:
            metric = metric_column.name
            func = "AVG" if aggregate == "avg" else aggregate.upper()
            if datetime_columns:
                group_column = datetime_columns[0].name
                return (
                    f"SELECT {self._date_expression(group_column, db_type)} AS day, {func}({metric}) AS value "
                    f"FROM {table_id} GROUP BY 1 ORDER BY 1 LIMIT {limit};"
                )
            dimension = dimension_columns[0].name if dimension_columns else "*"
            group_clause = f"GROUP BY {dimension}" if dimension != "*" else ""
            order_clause = "ORDER BY value DESC" if dimension != "*" else ""
            return (
                f"SELECT {dimension}, {func}({metric}) AS value FROM {table_id} "
                f"{group_clause} {order_clause} LIMIT {limit};"
            ).replace("  ", " ").strip()

        columns = ", ".join(column.name for column in (dimension_columns[:3] or table.columns[:8])) or "*"
        return f"SELECT {columns} FROM {table_id} LIMIT {limit};"

    def _simplify_for_group_count_intent(
        self,
        sql: str,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
    ) -> str:
        return self._build_group_count_sql(question, rewritten_query, schema_context) or sql

    def _build_group_count_sql(
        self,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
    ) -> str | None:
        text = f"{question} {rewritten_query}".lower()
        if "按" not in question and " by " not in f" {text} ":
            return None
        if not any(term in text for term in ("统计", "数量", "记录数", "配置数量", "count", "number of")):
            return None

        table = self._find_explicit_table(question, rewritten_query, schema_context)
        if table is None:
            return None
        column = self._find_group_column(question, rewritten_query, table)
        if column is None:
            return None

        column_name = column.name
        table_id = table_name(table)
        return f"SELECT {column_name}, COUNT(*) AS row_count FROM {table_id} GROUP BY {column_name};"

    def _find_explicit_table(
        self,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
    ) -> TableSchema | None:
        text = f"{question} {rewritten_query}".lower().replace(" ", "")
        matches: list[TableSchema] = []
        for table in schema_context:
            candidates = [
                table_name(table),
                str(getattr(table, "comment", None) or getattr(table, "table_comment", None) or ""),
            ]
            if any(candidate and candidate.lower().replace(" ", "") in text for candidate in candidates):
                matches.append(table)
        if len(matches) == 1:
            return matches[0]
        return None

    def _find_group_column(self, question: str, rewritten_query: str, table: TableSchema):
        raw_text = f"{question} {rewritten_query}".lower()
        compact_text = raw_text.replace(" ", "")
        matches = []
        for column in table.columns:
            column_name = column.name.lower()
            comment = str(getattr(column, "comment", None) or "").lower().replace(" ", "")
            if column_name and re.search(rf"(?<![a-z0-9_]){re.escape(column_name)}(?![a-z0-9_])", raw_text):
                matches.append((len(column_name), column))
                continue
            if comment and len(comment) >= 2 and comment in compact_text:
                matches.append((len(comment), column))
        if not matches:
            return None
        matches.sort(key=lambda item: item[0], reverse=True)
        return matches[0][1]

    def _simplify_for_short_intent(
        self,
        sql: str,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
        db_type: str,
    ) -> str:
        if not self._is_simple_count_question(question, rewritten_query):
            return sql
        explicit_table_count = self._build_simple_table_count_sql(question, rewritten_query, schema_context)
        if explicit_table_count:
            return explicit_table_count
        normalized = sql.lower()
        if self._is_single_row_aggregate(sql) and " join " not in f" {normalized} ":
            return sql.rstrip(";") + ";"
        if " join " not in f" {normalized} " and " group by " not in f" {normalized} " and " order by " not in f" {normalized} ":
            return sql.rstrip(";") + ";"
        simplified = self._build_simple_active_user_count_sql(question, rewritten_query, schema_context, db_type)
        return simplified or sql

    def _build_simple_table_count_sql(
        self,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
    ) -> str | None:
        text = f"{question} {rewritten_query}".lower().replace(" ", "")
        if not any(token in text for token in ("总记录数", "记录数", "数据量", "rowcount", "count")):
            return None

        matches: list[TableSchema] = []
        for table in schema_context:
            candidates = [
                table_name(table),
                str(getattr(table, "comment", None) or getattr(table, "table_comment", None) or ""),
            ]
            if any(candidate and candidate.lower().replace(" ", "") in text for candidate in candidates):
                matches.append(table)

        if len(matches) != 1:
            return None

        return f"SELECT COUNT(*) AS row_count FROM {table_name(matches[0])};"

    def _build_simple_active_user_count_sql(
        self,
        question: str,
        rewritten_query: str,
        schema_context: list[TableSchema],
        db_type: str,
    ) -> str | None:
        text = f"{question} {rewritten_query}".lower()
        if not any(token in text for token in ("活跃用户", "active user", "active users")):
            return None
        usage_table = self._find_table_with_columns(schema_context, required=("user_id",), preferred=("usage", "log", "record"))
        if usage_table is None:
            return None
        table_id = table_name(usage_table)
        user_column = self._find_column_name(usage_table, ("user_id", "userid", "uid"))
        if user_column is None:
            return None
        time_column = self._find_column_name_by_question(
            usage_table,
            question,
            rewritten_query,
            ("used_at", "usage_time", "used_time", "created_at", "create_time", "created_time", "updated_at"),
        )
        where_clause = self._time_filter_clause(time_column, question, rewritten_query, db_type) if time_column else ""
        sql = f"SELECT COUNT(DISTINCT {user_column}) AS active_user_count FROM {table_id}"
        if where_clause:
            sql += f" WHERE {where_clause}"
        return sql + ";"

    @staticmethod
    def _find_table_with_columns(
        schema_context: list[TableSchema],
        *,
        required: tuple[str, ...],
        preferred: tuple[str, ...] = (),
    ) -> TableSchema | None:
        candidates: list[tuple[int, TableSchema]] = []
        for table in schema_context:
            names = {column.name.lower() for column in table.columns}
            if not all(name.lower() in names for name in required):
                continue
            table_label = table_name(table).lower()
            score = sum(1 for token in preferred if token in table_label)
            candidates.append((score, table))
        if not candidates:
            return None
        candidates.sort(key=lambda item: item[0], reverse=True)
        return candidates[0][1]

    @staticmethod
    def _find_column_name(table: TableSchema, candidates: tuple[str, ...]) -> str | None:
        by_lower = {column.name.lower(): column.name for column in table.columns}
        for candidate in candidates:
            if candidate.lower() in by_lower:
                return by_lower[candidate.lower()]
        return None

    @classmethod
    def _find_column_name_by_question(
        cls,
        table: TableSchema,
        question: str,
        rewritten_query: str,
        candidates: tuple[str, ...],
    ) -> str | None:
        text = f"{question} {rewritten_query}".lower()
        if any(token in text for token in ("活跃", "使用", "usage", "active")):
            usage_column = cls._find_column_name(table, ("used_at", "usage_time", "used_time"))
            if usage_column:
                return usage_column
        return cls._find_column_name(table, candidates)

    @staticmethod
    def _time_filter_clause(column_name: str, question: str, rewritten_query: str, db_type: str) -> str:
        text = f"{question} {rewritten_query}".lower()
        days = 7 if any(token in text for token in ("最近一周", "近一周", "最近7天", "近7天", "last week", "last 7 days")) else None
        if days is None:
            return ""
        normalized_db = db_type.lower()
        if normalized_db == "postgresql":
            return f"{column_name} >= NOW() - INTERVAL '{days} days'"
        if normalized_db == "sqlite":
            return f"{column_name} >= datetime('now', '-{days} day')"
        return f"{column_name} >= DATE_SUB(NOW(), INTERVAL {days} DAY)"

    @classmethod
    def _should_append_limit(cls, sql: str, question: str, rewritten_query: str) -> bool:
        normalized = cls._normalize_sql(sql)
        if not normalized.startswith("select "):
            return False
        if re.search(r"\blimit\b", normalized):
            return False
        if cls._is_simple_count_question(question, rewritten_query):
            return False
        if cls._is_single_row_aggregate(sql):
            return False
        if " group by " in f" {normalized} " and re.search(r"\b(count|sum|avg|min|max)\s*\(", normalized):
            return False
        return True

    @staticmethod
    def _normalize_sql(sql: str) -> str:
        return " ".join(sql.strip().rstrip(";").lower().split())

    @classmethod
    def _is_single_row_aggregate(cls, sql: str) -> bool:
        normalized = cls._normalize_sql(sql)
        if " group by " in f" {normalized} ":
            return False
        return bool(re.search(r"\b(count|sum|avg|min|max)\s*\(", normalized))

    @staticmethod
    def _is_simple_count_question(question: str, rewritten_query: str = "") -> bool:
        question_text = question.lower()
        text = f"{question} {rewritten_query}".lower()
        breakdown_terms = (
            "排行",
            "排名",
            "榜",
            "top",
            "前",
            "列表",
            "清单",
            "明细",
            "详情",
            "分别",
            "每个",
            "按",
            "group",
            "rank",
            "ranking",
            "list",
            "detail",
        )
        if any(term in question_text for term in breakdown_terms):
            return False
        explicit_single_count_terms = (
            "总记录数",
            "记录数",
            "数据量",
            "总条数",
            "多少条",
            "row count",
            "total records",
            "record count",
        )
        if any(term in question_text for term in explicit_single_count_terms):
            return True
        if any(term in text for term in breakdown_terms):
            return False
        count_terms = (
            "数量",
            "多少",
            "总数",
            "统计",
            "计数",
            "活跃用户",
            "count",
            "how many",
            "number of",
        )
        return any(term in text for term in count_terms)

    @classmethod
    def _filter_simple_count_examples(cls, examples: list[FewShotExample]) -> list[FewShotExample]:
        kept: list[FewShotExample] = []
        for example in examples:
            normalized_sql = cls._normalize_sql(example.sql)
            has_ranking_shape = any(
                token in f" {normalized_sql} "
                for token in (" join ", " group by ", " order by ")
            )
            is_single_count = cls._is_single_row_aggregate(example.sql)
            if is_single_count and not has_ranking_shape:
                kept.append(example)
        return kept or examples

    @staticmethod
    def _clean_sql(text: str) -> str:
        cleaned = text.strip().strip("`")
        return re.sub(r"^sql\s*", "", cleaned, flags=re.IGNORECASE)

    def _date_expression(self, column_name: str, db_type: str) -> str:
        normalized = db_type.lower()
        if normalized == "postgresql":
            return f"DATE_TRUNC('day', {column_name})"
        if normalized == "mysql":
            return f"DATE({column_name})"
        return f"DATE({column_name})"

from __future__ import annotations

from .few_shot_examples import format_few_shot_examples


SQL_GENERATION_PROMPT = """
You are a senior {db_type} database engineer. Generate one accurate SELECT query for the user's question.

## Schema
{schema_context}

## Rules
1. Output SQL only. Do not include explanations, markdown fences, or comments.
2. Generate SELECT statements only. Never generate write operations.
3. Use valid {db_type} syntax and native date/time functions.
4. Follow the shortest SQL principle: use only the tables, columns, joins, grouping, ordering, and limits required to answer the question.
5. Do not join user/profile/name tables just to display names unless the user asks for names, detail rows, lists, rankings, or top-N results.
6. For questions asking "数量/多少/总数/统计/count/how many", prefer a single aggregate such as COUNT(*) or COUNT(DISTINCT key).
7. For a single aggregate answer without GROUP BY, do not add LIMIT.
8. Add LIMIT only for detail, list, ranking, or grouped multi-row result queries.

## Examples
{few_shot_examples}

## Question
{question}

SQL:
""".strip()

SYSTEM_PROMPT = SQL_GENERATION_PROMPT


def build_sql_generation_prompt(question: str, schema_context: str, db_type: str) -> str:
    normalized_db_type = db_type.strip().lower()
    return SQL_GENERATION_PROMPT.format(
        question=question.strip(),
        schema_context=schema_context.strip() or "No schema provided.",
        db_type=normalized_db_type,
        few_shot_examples=format_few_shot_examples(normalized_db_type),
    )

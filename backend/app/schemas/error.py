from __future__ import annotations

from .base import SchemaModel


class ErrorDetail(SchemaModel):
    message: str
    reason: str | None = None
    suggestion: str | None = None
    technical_detail: str | None = None
    error_type: str | None = None


def error_detail(
    *,
    message: str,
    reason: str | None = None,
    suggestion: str | None = None,
    technical_detail: str | None = None,
    error_type: str | None = None,
) -> dict[str, str | None]:
    return ErrorDetail(
        message=message,
        reason=reason,
        suggestion=suggestion,
        technical_detail=technical_detail,
        error_type=error_type,
    ).model_dump(mode="json")

from __future__ import annotations

from app.schemas.error import error_detail


def test_error_detail_has_user_and_technical_fields():
    detail = error_detail(
        message="连接失败",
        reason="端口无法连接。",
        suggestion="检查主机和端口。",
        technical_detail="ConnectionRefusedError",
        error_type="connection_refused",
    )

    assert detail["message"] == "连接失败"
    assert detail["reason"] == "端口无法连接。"
    assert detail["suggestion"] == "检查主机和端口。"
    assert detail["technical_detail"] == "ConnectionRefusedError"
    assert detail["error_type"] == "connection_refused"

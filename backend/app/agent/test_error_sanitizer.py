from __future__ import annotations

from app.agent.utils import build_user_friendly_error


def test_connection_error_filters_mojibake_and_keeps_endpoint():
    raw = (
        "(psycopg.OperationalError) connection failed: connection to server at "
        "\"127.0.0.1\", port 5432 failed: ���������� root ������ "
        "Multiple connection attempts failed. All failures were: host: 'localhost', "
        "port: 5432, hostaddr: '::1': connection failed: connection to server at "
        "\"::1\", port 5432 failed: ����������"
    )

    error_type, message, suggestion = build_user_friendly_error(raw)

    assert error_type == "connection_error"
    assert "Database connection failed." in message
    assert "127.0.0.1" in message
    assert "5432" in message
    assert "root" in message
    assert "����" not in message
    assert "Multiple connection attempts" not in message
    assert suggestion

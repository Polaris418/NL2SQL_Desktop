from fastapi import APIRouter, Depends, HTTPException, status

from app.agent.utils import build_user_friendly_error, log_exception_details
from app.core.dependencies import get_db_manager, get_rag_index_manager
from app.db.connectors.base import DBConnectorError
from app.db.manager import DBManager
from app.schemas.error import error_detail
from app.schemas.connection import ConnectionCreate, ConnectionStatus, ConnectionTestResult, SchemaCacheEntry
from app.core.rag_index_manager import RAGIndexManager

router = APIRouter(tags=["connections"])


def _friendly_http_exception(
    exc: Exception,
    *,
    action: str,
    connection_id: str | None = None,
    status_code: int = status.HTTP_400_BAD_REQUEST,
    extra: dict[str, str] | None = None,
) -> HTTPException:
    log_extra: dict[str, str] = {"action": action}
    if connection_id is not None:
        log_extra["connection_id"] = connection_id
    if extra:
        log_extra.update(extra)

    if isinstance(exc, KeyError):
        log_exception_details(action, exc=exc, extra=log_extra)
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=error_detail(
                message="数据库连接不存在",
                reason="找不到对应的连接 ID。",
                suggestion="请返回连接列表重新选择，或新建数据库连接。",
                technical_detail=str(exc),
                error_type="not_found",
            ),
        )

    error_type, friendly_message, suggestion = build_user_friendly_error(str(exc))
    log_exception_details(action, exc=exc, extra=log_extra)
    return HTTPException(
        status_code=status_code,
        detail=error_detail(
            message=friendly_message,
            reason=f"{action}，后端无法完成当前数据库操作。",
            suggestion=suggestion,
            technical_detail=str(exc),
            error_type=error_type,
        ),
    )


@router.post("/connections", response_model=ConnectionStatus, status_code=status.HTTP_201_CREATED)
async def create_connection(
    payload: ConnectionCreate,
    db_manager: DBManager = Depends(get_db_manager),
    rag_index_manager: RAGIndexManager = Depends(get_rag_index_manager),
) -> ConnectionStatus:
    try:
        connection_status = db_manager.create_connection(payload)
        if hasattr(rag_index_manager, "schedule_rebuild"):
            rag_index_manager.schedule_rebuild(connection_status.id)
        return connection_status
    except (DBConnectorError, ValueError) as exc:
        raise _friendly_http_exception(
            exc,
            action="Connection creation failed",
            status_code=status.HTTP_400_BAD_REQUEST,
            extra={"name": payload.name, "db_type": getattr(payload.db_type, "value", str(payload.db_type))},
        ) from exc


@router.get("/connections", response_model=list[ConnectionStatus])
async def list_connections(db_manager: DBManager = Depends(get_db_manager)) -> list[ConnectionStatus]:
    return db_manager.list_connections()


@router.delete("/connections/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_connection(
    connection_id: str,
    db_manager: DBManager = Depends(get_db_manager),
) -> None:
    if not db_manager.delete_connection(connection_id):
        raise HTTPException(
            status_code=404,
            detail=error_detail(
                message="数据库连接不存在",
                reason="要删除的连接 ID 不存在。",
                suggestion="请刷新连接列表后再操作。",
                error_type="not_found",
            ),
        )


@router.post("/connections/{connection_id}/sync", response_model=SchemaCacheEntry)
async def refresh_schema(
    connection_id: str,
    db_manager: DBManager = Depends(get_db_manager),
    rag_index_manager: RAGIndexManager = Depends(get_rag_index_manager),
) -> SchemaCacheEntry:
    try:
        schema_cache = db_manager.refresh_schema_cache(connection_id)
        if hasattr(rag_index_manager, "schedule_rebuild"):
            rag_index_manager.schedule_rebuild(connection_id)
        return schema_cache
    except (KeyError, DBConnectorError) as exc:
        raise _friendly_http_exception(
            exc,
            action="Schema refresh failed",
            connection_id=connection_id,
        ) from exc


@router.post("/connections/{connection_id}/test", response_model=ConnectionTestResult)
async def test_connection(connection_id: str, db_manager: DBManager = Depends(get_db_manager)) -> ConnectionTestResult:
    try:
        return db_manager.test_connection(connection_id)
    except (KeyError, DBConnectorError, ValueError) as exc:
        raise _friendly_http_exception(
            exc,
            action="Connection test failed",
            connection_id=connection_id,
        ) from exc


@router.get("/connections/{connection_id}/schema", response_model=SchemaCacheEntry)
async def get_schema(connection_id: str, db_manager: DBManager = Depends(get_db_manager)) -> SchemaCacheEntry:
    if hasattr(db_manager, "get_connection_status"):
        try:
            db_manager.get_connection_status(connection_id)
        except KeyError as exc:
            raise _friendly_http_exception(
                exc,
                action="Schema lookup failed",
                connection_id=connection_id,
            ) from exc
    schema_cache = db_manager.get_schema_cache(connection_id)
    if schema_cache is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=error_detail(
                message="Schema 缓存不存在",
                reason="当前连接还没有可用的表结构缓存。",
                suggestion="请先测试连接成功，再同步 Schema。",
                error_type="not_found",
            ),
        )
    return schema_cache

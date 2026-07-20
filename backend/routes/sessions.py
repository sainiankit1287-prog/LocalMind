"""
routes/sessions.py
------------------
REST API for managing chat sessions.

GET    /sessions              — list all sessions
POST   /sessions              — create a new session
GET    /sessions/{id}         — get session with messages
PATCH  /sessions/{id}         — rename, archive, pin, favorite
DELETE /sessions/{id}         — delete a session
"""

import logging
import uuid
from typing import Optional
from fastapi import APIRouter, HTTPException, Query

from models.schemas import (
    CreateSessionRequest,
    UpdateSessionRequest,
    ChatSessionResponse,
    SessionWithMessages,
    ChatMessageResponse,
    SourceDocument,
)
import database as db_ops

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/sessions", tags=["Sessions"])


def _session_to_schema(s: dict) -> ChatSessionResponse:
    return ChatSessionResponse(
        id=s["id"],
        title=s["title"],
        created_at=s["created_at"],
        updated_at=s["updated_at"],
        mode=s["mode"],
        is_archived=bool(s.get("is_archived", False)),
        is_pinned=bool(s.get("is_pinned", False)),
        is_favorite=bool(s.get("is_favorite", False)),
        message_count=s.get("message_count", 0),
    )


def _msg_to_schema(m: dict) -> ChatMessageResponse:
    raw_sources = m.get("sources", [])
    sources = []
    for src in raw_sources:
        try:
            sources.append(SourceDocument(
                content=src.get("content", ""),
                source_file=src.get("source_file", ""),
                page=src.get("page"),
                similarity_score=src.get("similarity_score", 0.0),
                rank=src.get("rank", 0),
                chunk_id=src.get("chunk_id"),
            ))
        except Exception:
            pass
    return ChatMessageResponse(
        id=m["id"],
        session_id=m["session_id"],
        role=m["role"],
        content=m["content"],
        sources=sources,
        mode_used=m.get("mode_used", ""),
        model=m.get("model", ""),
        tokens=m.get("tokens", 0),
        created_at=m["created_at"],
    )


@router.get("", response_model=list[ChatSessionResponse])
async def list_sessions(
    include_archived: bool = Query(default=False),
):
    """List all chat sessions ordered by most recently updated."""
    sessions = db_ops.list_sessions(include_archived=include_archived)
    return [_session_to_schema(s) for s in sessions]


@router.post("", response_model=ChatSessionResponse)
async def create_session(request: CreateSessionRequest):
    """Create a new chat session."""
    session_id = str(uuid.uuid4())
    session = db_ops.create_session(
        session_id=session_id,
        title=request.title,
        mode=request.mode,
    )
    return _session_to_schema(session)


@router.get("/{session_id}", response_model=SessionWithMessages)
async def get_session(session_id: str):
    """Get a session with its full message history."""
    session = db_ops.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    messages = db_ops.get_messages(session_id)

    session_schema = _session_to_schema(session)
    return SessionWithMessages(
        **session_schema.model_dump(),
        messages=[_msg_to_schema(m) for m in messages],
    )


@router.patch("/{session_id}", response_model=ChatSessionResponse)
async def update_session(session_id: str, request: UpdateSessionRequest):
    """Update session properties (title, mode, archived, pinned, favorite)."""
    session = db_ops.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    updates = {}
    if request.title is not None:
        updates["title"] = request.title
    if request.mode is not None:
        updates["mode"] = request.mode
    if request.is_archived is not None:
        updates["is_archived"] = 1 if request.is_archived else 0
    if request.is_pinned is not None:
        updates["is_pinned"] = 1 if request.is_pinned else 0
    if request.is_favorite is not None:
        updates["is_favorite"] = 1 if request.is_favorite else 0

    if updates:
        db_ops.update_session(session_id, **updates)

    updated = db_ops.get_session(session_id)
    return _session_to_schema(updated)


@router.delete("/{session_id}")
async def delete_session(session_id: str):
    """Delete a session and all its messages."""
    session = db_ops.get_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail=f"Session '{session_id}' not found.")

    db_ops.delete_session(session_id)
    return {"success": True, "message": f"Session '{session_id}' deleted."}

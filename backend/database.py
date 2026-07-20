"""
database.py
-----------
SQLite persistence layer for the RAG AI Assistant.

Tables:
  documents    — PDF metadata (upload date, size, pages, chunks, model, status)
  chunks       — Individual chunk records (linked to documents)
  chat_sessions — Conversation sessions
  chat_messages — Messages within sessions

All queries use parameterized statements to prevent SQL injection.
DB file is auto-created at config.DB_PATH on first run.
"""

import sqlite3
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional
from contextlib import contextmanager

import config

logger = logging.getLogger(__name__)


# ─── Schema ──────────────────────────────────────────────────────────────────

SCHEMA_SQL = """
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;

CREATE TABLE IF NOT EXISTS documents (
    id                TEXT PRIMARY KEY,
    filename          TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL,
    upload_timestamp  TEXT NOT NULL,
    file_size_bytes   INTEGER NOT NULL DEFAULT 0,
    total_pages       INTEGER NOT NULL DEFAULT 0,
    total_chunks      INTEGER NOT NULL DEFAULT 0,
    embedding_model   TEXT NOT NULL DEFAULT '',
    vector_collection TEXT NOT NULL DEFAULT '',
    status            TEXT NOT NULL DEFAULT 'ready',
    extra_meta        TEXT DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS chunks (
    id               TEXT PRIMARY KEY,
    document_id      TEXT NOT NULL,
    chunk_index      INTEGER NOT NULL,
    content          TEXT NOT NULL,
    page_number      INTEGER DEFAULT 0,
    content_length   INTEGER DEFAULT 0,
    token_count      INTEGER DEFAULT 0,
    embedding_status TEXT NOT NULL DEFAULT 'embedded',
    embedding_model  TEXT NOT NULL DEFAULT '',
    created_at       TEXT NOT NULL,
    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chat_sessions (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL DEFAULT 'New Chat',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL,
    mode        TEXT NOT NULL DEFAULT 'auto',
    is_archived INTEGER NOT NULL DEFAULT 0,
    is_pinned   INTEGER NOT NULL DEFAULT 0,
    is_favorite INTEGER NOT NULL DEFAULT 0,
    message_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS chat_messages (
    id           TEXT PRIMARY KEY,
    session_id   TEXT NOT NULL,
    role         TEXT NOT NULL,
    content      TEXT NOT NULL,
    sources      TEXT DEFAULT '[]',
    mode_used    TEXT DEFAULT '',
    model        TEXT DEFAULT '',
    tokens       INTEGER DEFAULT 0,
    created_at   TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chunks_document_id ON chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_messages_session_id ON chat_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_messages_created ON chat_messages(created_at);
CREATE INDEX IF NOT EXISTS idx_sessions_updated ON chat_sessions(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_documents_upload ON documents(upload_timestamp DESC);
"""


# ─── Connection ──────────────────────────────────────────────────────────────

def get_connection() -> sqlite3.Connection:
    """Return a raw SQLite connection with row_factory set to Row.

    WAL (Write-Ahead Logging) mode is enabled on every connection to allow
    concurrent readers while a write is in progress, which prevents lock
    contention between the FastAPI request handler and background tasks.
    """
    conn = sqlite3.connect(config.DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


@contextmanager
def db():
    """Context manager yielding an auto-commit connection."""
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    """Create all tables if they don't exist. Called once at startup."""
    try:
        Path(config.DB_PATH).parent.mkdir(parents=True, exist_ok=True)
        conn = get_connection()
        conn.executescript(SCHEMA_SQL)
        _migrate_schema(conn)
        conn.commit()
        conn.close()
        logger.info(f"Database initialized at {config.DB_PATH}")
    except Exception as e:
        logger.error(f"Database init failed: {e}")
        raise


def _migrate_schema(conn: sqlite3.Connection):
    """Apply lightweight schema migrations for existing databases."""
    cols = {row[1] for row in conn.execute("PRAGMA table_info(chunks)").fetchall()}
    if "token_count" not in cols:
        conn.execute("ALTER TABLE chunks ADD COLUMN token_count INTEGER DEFAULT 0")
    if "embedding_status" not in cols:
        conn.execute("ALTER TABLE chunks ADD COLUMN embedding_status TEXT NOT NULL DEFAULT 'embedded'")


# ─── Documents ────────────────────────────────────────────────────────────────

def insert_document(
    doc_id: str,
    filename: str,
    original_filename: str,
    file_size_bytes: int,
    total_pages: int,
    total_chunks: int,
    embedding_model: str,
    vector_collection: str,
    status: str = "ready",
) -> None:
    """Insert a new document record."""
    now = datetime.utcnow().isoformat()
    with db() as conn:
        conn.execute(
            """INSERT OR REPLACE INTO documents
               (id, filename, original_filename, upload_timestamp,
                file_size_bytes, total_pages, total_chunks,
                embedding_model, vector_collection, status, extra_meta)
               VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
            (doc_id, filename, original_filename, now,
             file_size_bytes, total_pages, total_chunks,
             embedding_model, vector_collection, status, "{}"),
        )
    logger.info(f"Document record created: {filename} ({doc_id})")


def get_document(filename: str) -> Optional[Dict[str, Any]]:
    """Get a single document by filename."""
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM documents WHERE filename=?", (filename,)
        ).fetchone()
    return dict(row) if row else None


def get_document_by_id(doc_id: str) -> Optional[Dict[str, Any]]:
    """Get a single document by ID."""
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM documents WHERE id=?", (doc_id,)
        ).fetchone()
    return dict(row) if row else None


def list_documents() -> List[Dict[str, Any]]:
    """List all documents ordered by upload date descending."""
    with db() as conn:
        rows = conn.execute(
            "SELECT * FROM documents ORDER BY upload_timestamp DESC"
        ).fetchall()
    return [dict(r) for r in rows]


def update_document_status(filename: str, status: str) -> None:
    """Update the processing status of a document."""
    with db() as conn:
        conn.execute(
            "UPDATE documents SET status=? WHERE filename=?",
            (status, filename),
        )


def update_document_chunks(filename: str, total_chunks: int) -> None:
    """Update chunk count after re-embedding."""
    with db() as conn:
        conn.execute(
            "UPDATE documents SET total_chunks=? WHERE filename=?",
            (total_chunks, filename),
        )


def rename_document_record(old_filename: str, new_filename: str) -> bool:
    """Rename a document record."""
    with db() as conn:
        result = conn.execute(
            "UPDATE documents SET filename=? WHERE filename=?",
            (new_filename, old_filename),
        )
    return result.rowcount > 0


def delete_document_record(filename: str) -> bool:
    """Delete a document record (chunks cascade)."""
    with db() as conn:
        result = conn.execute(
            "DELETE FROM documents WHERE filename=?", (filename,)
        )
    return result.rowcount > 0


def get_document_stats() -> Dict[str, Any]:
    """Get aggregate document statistics."""
    with db() as conn:
        row = conn.execute("""
            SELECT
                COUNT(*) as total_docs,
                SUM(total_pages) as total_pages,
                SUM(total_chunks) as total_chunks,
                SUM(file_size_bytes) as total_size_bytes
            FROM documents
        """).fetchone()
    return dict(row) if row else {}


# ─── Chunks ───────────────────────────────────────────────────────────────────

def insert_chunks(chunk_records: List[Dict[str, Any]]) -> None:
    """Bulk insert chunk records."""
    now = datetime.utcnow().isoformat()
    with db() as conn:
        conn.executemany(
            """INSERT OR REPLACE INTO chunks
               (id, document_id, chunk_index, content, page_number,
                content_length, token_count, embedding_status,
                embedding_model, created_at)
               VALUES (:id, :document_id, :chunk_index, :content,
                       :page_number, :content_length, :token_count,
                       :embedding_status, :embedding_model, :created_at)""",
            [
                {
                    **r,
                    "created_at": r.get("created_at", now),
                    "token_count": r.get("token_count", max(1, len(r.get("content", "")) // 4)),
                    "embedding_status": r.get("embedding_status", "embedded"),
                }
                for r in chunk_records
            ],
        )
    logger.info(f"Inserted {len(chunk_records)} chunk records")


def refresh_document_chunk_count(document_id: str) -> int:
    """Recalculate and update total_chunks for a document."""
    with db() as conn:
        count = conn.execute(
            "SELECT COUNT(*) FROM chunks WHERE document_id=?", (document_id,)
        ).fetchone()[0]
        conn.execute(
            "UPDATE documents SET total_chunks=? WHERE id=?",
            (count, document_id),
        )
    return count


def update_chunk_content(
    chunk_id: str,
    content: str,
    content_length: int,
    token_count: int,
) -> bool:
    """Update the text content and derived metrics for a single chunk.

    Called after a user edits a chunk in the UI. The corresponding
    ChromaDB embedding is updated separately by RAGService.update_chunk_content().

    Returns:
        True if the record was found and updated, False if not found.
    """
    with db() as conn:
        result = conn.execute(
            """UPDATE chunks SET content=?, content_length=?, token_count=?
               WHERE id=?""",
            (content, content_length, token_count, chunk_id),
        )
    return result.rowcount > 0


def update_chunk_embedding_status(chunk_id: str, embedding_model: str) -> bool:
    """Mark a chunk's embedding as up-to-date after re-embedding.

    Called after the ChromaDB vector for this chunk has been regenerated
    to keep the SQLite metadata in sync with the vector store.

    Returns:
        True if the record was found and updated, False if not found.
    """
    with db() as conn:
        result = conn.execute(
            """UPDATE chunks SET embedding_status='embedded', embedding_model=?
               WHERE id=?""",
            (embedding_model, chunk_id),
        )
    return result.rowcount > 0


def list_chunks(
    document_id: Optional[str] = None,
    search: Optional[str] = None,
    page_number: Optional[int] = None,
    embedding_status: Optional[str] = None,
    sort_by: str = "chunk_index",
    sort_order: str = "asc",
    page: int = 1,
    page_size: int = 50,
) -> Dict[str, Any]:
    """List chunks with optional filtering, sorting, and pagination."""
    where_clauses = []
    params: list = []

    if document_id:
        where_clauses.append("c.document_id=?")
        params.append(document_id)
    if search:
        where_clauses.append("c.content LIKE ?")
        params.append(f"%{search}%")
    if page_number is not None:
        where_clauses.append("c.page_number=?")
        params.append(page_number)
    if embedding_status:
        where_clauses.append("c.embedding_status=?")
        params.append(embedding_status)

    where_sql = ("WHERE " + " AND ".join(where_clauses)) if where_clauses else ""
    offset = (page - 1) * page_size

    sort_map = {
        "chunk_index": "c.chunk_index",
        "date": "c.created_at",
        "page": "c.page_number",
        "length": "c.content_length",
    }
    sort_col = sort_map.get(sort_by, "c.chunk_index")
    order = "DESC" if sort_order.lower() == "desc" else "ASC"

    with db() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) FROM chunks c {where_sql}", params
        ).fetchone()[0]
        rows = conn.execute(
            f"""SELECT c.*, d.filename as document_filename
                FROM chunks c
                JOIN documents d ON c.document_id=d.id
                {where_sql}
                ORDER BY {sort_col} {order}
                LIMIT ? OFFSET ?""",
            params + [page_size, offset],
        ).fetchall()

    return {
        "chunks": [dict(r) for r in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size if total else 1,
    }


def get_chunk(chunk_id: str) -> Optional[Dict[str, Any]]:
    """Get a single chunk by its ChromaDB ID."""
    with db() as conn:
        row = conn.execute(
            """SELECT c.*, d.filename as document_filename
               FROM chunks c
               JOIN documents d ON c.document_id=d.id
               WHERE c.id=?""",
            (chunk_id,),
        ).fetchone()
    return dict(row) if row else None


def delete_chunk_record(chunk_id: str) -> bool:
    """Delete a chunk record from the DB."""
    with db() as conn:
        result = conn.execute("DELETE FROM chunks WHERE id=?", (chunk_id,))
    return result.rowcount > 0


def delete_chunks_for_document(document_id: str) -> int:
    """Delete all chunks for a document. Returns count deleted."""
    with db() as conn:
        result = conn.execute(
            "DELETE FROM chunks WHERE document_id=?", (document_id,)
        )
    return result.rowcount


def get_chunk_ids_for_document(document_id: str) -> List[str]:
    """Get all ChromaDB IDs for a document's chunks."""
    with db() as conn:
        rows = conn.execute(
            "SELECT id FROM chunks WHERE document_id=?", (document_id,)
        ).fetchall()
    return [r[0] for r in rows]


# ─── Chat Sessions ─────────────────────────────────────────────────────────────

def create_session(session_id: str, title: str = "New Chat", mode: str = "auto") -> Dict[str, Any]:
    """Create a new chat session."""
    now = datetime.utcnow().isoformat()
    with db() as conn:
        conn.execute(
            """INSERT INTO chat_sessions
               (id, title, created_at, updated_at, mode, is_archived, is_pinned, is_favorite, message_count)
               VALUES (?,?,?,?,?,0,0,0,0)""",
            (session_id, title, now, now, mode),
        )
    return {"id": session_id, "title": title, "created_at": now, "updated_at": now, "mode": mode}


def list_sessions(include_archived: bool = False) -> List[Dict[str, Any]]:
    """List all sessions ordered by updated_at descending."""
    with db() as conn:
        query = """SELECT * FROM chat_sessions
                   WHERE is_archived=?
                   ORDER BY is_pinned DESC, updated_at DESC"""
        rows = conn.execute(query, (1 if include_archived else 0,)).fetchall()
    return [dict(r) for r in rows]


def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    """Get a single session by ID."""
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM chat_sessions WHERE id=?", (session_id,)
        ).fetchone()
    return dict(row) if row else None


def update_session(session_id: str, **kwargs) -> bool:
    """Update session fields (title, mode, is_archived, is_pinned, is_favorite)."""
    allowed = {"title", "mode", "is_archived", "is_pinned", "is_favorite"}
    updates = {k: v for k, v in kwargs.items() if k in allowed}
    if not updates:
        return False
    updates["updated_at"] = datetime.utcnow().isoformat()
    set_clause = ", ".join(f"{k}=?" for k in updates)
    with db() as conn:
        result = conn.execute(
            f"UPDATE chat_sessions SET {set_clause} WHERE id=?",
            list(updates.values()) + [session_id],
        )
    return result.rowcount > 0


def touch_session(session_id: str) -> None:
    """Update the session's updated_at timestamp and increment message count."""
    now = datetime.utcnow().isoformat()
    with db() as conn:
        conn.execute(
            "UPDATE chat_sessions SET updated_at=?, message_count=message_count+1 WHERE id=?",
            (now, session_id),
        )


def delete_session(session_id: str) -> bool:
    """Delete a session and all its messages (cascade)."""
    with db() as conn:
        result = conn.execute(
            "DELETE FROM chat_sessions WHERE id=?", (session_id,)
        )
    return result.rowcount > 0


# ─── Chat Messages ─────────────────────────────────────────────────────────────

def insert_message(
    message_id: str,
    session_id: str,
    role: str,
    content: str,
    sources: Optional[List[Dict]] = None,
    mode_used: str = "",
    model: str = "",
    tokens: int = 0,
) -> Dict[str, Any]:
    """Insert a chat message."""
    now = datetime.utcnow().isoformat()
    sources_json = json.dumps(sources or [])
    with db() as conn:
        conn.execute(
            """INSERT INTO chat_messages
               (id, session_id, role, content, sources, mode_used, model, tokens, created_at)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (message_id, session_id, role, content, sources_json, mode_used, model, tokens, now),
        )
    touch_session(session_id)
    return {
        "id": message_id, "session_id": session_id, "role": role,
        "content": content, "sources": sources or [], "mode_used": mode_used,
        "model": model, "tokens": tokens, "created_at": now,
    }


def get_messages(session_id: str, limit: int = 100) -> List[Dict[str, Any]]:
    """Get all messages for a session ordered by created_at."""
    with db() as conn:
        rows = conn.execute(
            """SELECT * FROM chat_messages
               WHERE session_id=?
               ORDER BY created_at ASC
               LIMIT ?""",
            (session_id, limit),
        ).fetchall()
    result = []
    for row in rows:
        d = dict(row)
        d["sources"] = json.loads(d.get("sources", "[]") or "[]")
        result.append(d)
    return result


def get_recent_messages(session_id: str, count: int = 20) -> List[Dict[str, Any]]:
    """Get the most recent N messages for context building."""
    with db() as conn:
        rows = conn.execute(
            """SELECT * FROM chat_messages
               WHERE session_id=?
               ORDER BY created_at DESC
               LIMIT ?""",
            (session_id, count),
        ).fetchall()
    result = []
    for row in reversed(rows):
        d = dict(row)
        d["sources"] = json.loads(d.get("sources", "[]") or "[]")
        result.append(d)
    return result


def delete_message(message_id: str) -> bool:
    """Delete a single message."""
    with db() as conn:
        result = conn.execute(
            "DELETE FROM chat_messages WHERE id=?", (message_id,)
        )
    return result.rowcount > 0


# ─── Analytics ────────────────────────────────────────────────────────────────

def get_analytics() -> Dict[str, Any]:
    """Aggregate statistics for the analytics dashboard."""
    with db() as conn:
        doc_stats = conn.execute("""
            SELECT COUNT(*) as total_docs,
                   COALESCE(SUM(total_pages), 0) as total_pages,
                   COALESCE(SUM(total_chunks), 0) as total_chunks,
                   COALESCE(SUM(file_size_bytes), 0) as total_size_bytes
            FROM documents
        """).fetchone()

        session_stats = conn.execute("""
            SELECT COUNT(*) as total_sessions,
                   COALESCE(SUM(message_count), 0) as total_messages
            FROM chat_sessions WHERE is_archived=0
        """).fetchone()

        msg_today = conn.execute("""
            SELECT COUNT(*) FROM chat_messages
            WHERE date(created_at)=date('now')
        """).fetchone()[0]

        top_docs = conn.execute("""
            SELECT d.filename, COUNT(m.id) as mention_count
            FROM chat_messages m
            JOIN chat_sessions s ON m.session_id=s.id
            CROSS JOIN documents d
            WHERE m.sources LIKE '%' || d.filename || '%'
            GROUP BY d.filename
            ORDER BY mention_count DESC
            LIMIT 5
        """).fetchall()

        embedding_models = conn.execute("""
            SELECT embedding_model, COUNT(*) as count
            FROM documents GROUP BY embedding_model
        """).fetchall()

    return {
        "total_documents": doc_stats["total_docs"],
        "total_pages": doc_stats["total_pages"],
        "total_chunks": doc_stats["total_chunks"],
        "total_size_bytes": doc_stats["total_size_bytes"],
        "total_sessions": session_stats["total_sessions"],
        "total_messages": session_stats["total_messages"],
        "messages_today": msg_today,
        "top_documents": [dict(r) for r in top_docs],
        "embedding_models": [dict(r) for r in embedding_models],
    }

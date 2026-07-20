"""
routes/chunks.py
----------------
GET    /chunks                  — paginated list with search/filter/sort
GET    /chunks/{id}             — single chunk details
PUT    /chunks/{id}             — edit chunk content (+ re-embed)
DELETE /chunks/{id}             — delete chunk from ChromaDB + SQLite
POST   /chunks/{id}/reembed     — re-embed a single chunk
POST   /chunks/reembed          — re-embed multiple chunks
"""

import logging
from typing import Optional, Literal
from fastapi import APIRouter, HTTPException, Query, Depends

from models.schemas import (
    ChunkResponse,
    ChunksListResponse,
    DeleteChunkResponse,
    UpdateChunkRequest,
    ReembedChunksRequest,
    ReembedResponse,
    BulkReembedResponse,
)
from services.rag_service import RAGService, get_rag_service
import database as db_ops

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/chunks", tags=["Chunks"])


def _to_chunk_response(c: dict) -> ChunkResponse:
    return ChunkResponse(
        id=c["id"],
        document_id=c["document_id"],
        document_filename=c.get("document_filename", ""),
        chunk_index=c["chunk_index"],
        content=c["content"],
        page_number=c.get("page_number", 0),
        content_length=c.get("content_length", len(c["content"])),
        token_count=c.get("token_count", max(1, len(c.get("content", "")) // 4)),
        embedding_status=c.get("embedding_status", "embedded"),
        embedding_model=c.get("embedding_model", ""),
        created_at=c["created_at"],
    )


@router.get("", response_model=ChunksListResponse)
async def list_chunks(
    document_id: Optional[str] = Query(default=None, description="Filter by document ID"),
    search: Optional[str] = Query(default=None, description="Search chunk content"),
    page_number: Optional[int] = Query(default=None, description="Filter by PDF page number"),
    embedding_status: Optional[str] = Query(default=None, description="Filter by embedding status"),
    sort_by: Literal["chunk_index", "date", "page", "length"] = Query(default="chunk_index"),
    sort_order: Literal["asc", "desc"] = Query(default="asc"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
):
    """List all chunks with optional filtering, sorting, and pagination."""
    try:
        result = db_ops.list_chunks(
            document_id=document_id,
            search=search,
            page_number=page_number,
            embedding_status=embedding_status,
            sort_by=sort_by,
            sort_order=sort_order,
            page=page,
            page_size=page_size,
        )
        chunks = [_to_chunk_response(c) for c in result["chunks"]]
        return ChunksListResponse(
            chunks=chunks,
            total=result["total"],
            page=result["page"],
            page_size=result["page_size"],
            total_pages=result["total_pages"],
        )
    except Exception as e:
        logger.error(f"List chunks error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/reembed", response_model=BulkReembedResponse)
async def reembed_chunks_bulk(
    request: ReembedChunksRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Regenerate embeddings for multiple chunks."""
    try:
        result = rag_service.reembed_chunks(request.chunk_ids)
        return BulkReembedResponse(success=result["success"], failed=result["failed"])
    except Exception as e:
        logger.error(f"Bulk re-embed error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/{chunk_id}", response_model=ChunkResponse)
async def get_chunk(chunk_id: str):
    """Get details for a single chunk."""
    chunk = db_ops.get_chunk(chunk_id)
    if not chunk:
        raise HTTPException(status_code=404, detail=f"Chunk '{chunk_id}' not found.")
    return _to_chunk_response(chunk)


@router.put("/{chunk_id}", response_model=ChunkResponse)
async def update_chunk(
    chunk_id: str,
    request: UpdateChunkRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Edit chunk content and regenerate its embedding."""
    try:
        updated = rag_service.update_chunk_content(chunk_id, request.content)
        if not updated:
            raise HTTPException(status_code=404, detail=f"Chunk '{chunk_id}' not found.")
        return _to_chunk_response(updated)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Update chunk error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/{chunk_id}", response_model=DeleteChunkResponse)
async def delete_chunk(
    chunk_id: str,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Delete a single chunk from ChromaDB and the SQLite database."""
    success = rag_service.delete_chunk(chunk_id)
    if not success:
        raise HTTPException(status_code=404, detail=f"Chunk '{chunk_id}' not found or could not be deleted.")
    return DeleteChunkResponse(
        success=True,
        message=f"Chunk '{chunk_id}' deleted from vector store, database, and caches.",
        chunk_id=chunk_id,
    )


@router.post("/{chunk_id}/reembed", response_model=ReembedResponse)
async def reembed_chunk(
    chunk_id: str,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Regenerate embedding for a single chunk."""
    try:
        result = rag_service.reembed_chunk(chunk_id)
        return ReembedResponse(
            success=True,
            chunk_id=result["chunk_id"],
            embedding_model=result["embedding_model"],
            message=f"Chunk '{chunk_id}' re-embedded successfully.",
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"Re-embed chunk error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/reembed", response_model=BulkReembedResponse)
async def reembed_chunks_bulk(
    request: ReembedChunksRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Regenerate embeddings for multiple chunks."""
    try:
        result = rag_service.reembed_chunks(request.chunk_ids)
        return BulkReembedResponse(success=result["success"], failed=result["failed"])
    except Exception as e:
        logger.error(f"Bulk re-embed error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

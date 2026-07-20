"""
routes/documents.py
-------------------
GET    /documents                        — list indexed documents (backward-compatible)
GET    /documents/detail                 — full metadata list (new)
DELETE /document/{filename}              — remove a specific document (backward-compatible)
DELETE /reset                            — clear all documents
GET    /documents/{filename}/detail      — single document full metadata
POST   /documents/{filename}/reembed     — re-embed a document
PATCH  /documents/{filename}/rename      — rename a document
"""

import logging
import os
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import FileResponse

from models.schemas import (
    DocumentsResponse,
    DocumentInfo,
    DeleteDocumentResponse,
    ResetResponse,
    DocumentDetail,
    DocumentsDetailResponse,
    RenameDocumentRequest,
)
from services.rag_service import RAGService, get_rag_service
from services.document_service import delete_upload, clear_uploads
import database as db_ops
import config

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/documents", response_model=DocumentsResponse, tags=["Documents"])
async def list_documents(rag_service: RAGService = Depends(get_rag_service)):
    """List all indexed documents (backward-compatible)."""
    try:
        result = rag_service.get_documents()
        docs = [
            DocumentInfo(
                filename=d["filename"],
                chunks=d["chunks"],
                source=d.get("source", d["filename"]),
            )
            for d in result["documents"]
        ]
        return DocumentsResponse(
            documents=docs,
            total_chunks=result["total_chunks"],
        )
    except Exception as e:
        logger.error(f"Failed to list documents: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/documents/detail", response_model=DocumentsDetailResponse, tags=["Documents"])
async def list_documents_detail(rag_service: RAGService = Depends(get_rag_service)):
    """Return full document metadata list from SQLite."""
    try:
        docs = rag_service.get_documents_detail()
        total_chunks = rag_service.get_vector_db_count()
        return DocumentsDetailResponse(
            documents=[
                DocumentDetail(
                    id=d["id"],
                    filename=d["filename"],
                    original_filename=d.get("original_filename", d["filename"]),
                    upload_timestamp=d["upload_timestamp"],
                    file_size_bytes=d.get("file_size_bytes", 0),
                    total_pages=d.get("total_pages", 0),
                    total_chunks=d.get("total_chunks", 0),
                    embedding_model=d.get("embedding_model", ""),
                    vector_collection=d.get("vector_collection", ""),
                    status=d.get("status", "ready"),
                )
                for d in docs
            ],
            total_chunks=total_chunks,
            total_documents=len(docs),
        )
    except Exception as e:
        logger.error(f"Failed to list documents detail: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/documents/{filename}/detail", response_model=DocumentDetail, tags=["Documents"])
async def get_document_detail(filename: str):
    """Get full metadata for a single document."""
    doc = db_ops.get_document(filename)
    if not doc:
        raise HTTPException(status_code=404, detail=f"Document '{filename}' not found.")
    return DocumentDetail(
        id=doc["id"],
        filename=doc["filename"],
        original_filename=doc.get("original_filename", doc["filename"]),
        upload_timestamp=doc["upload_timestamp"],
        file_size_bytes=doc.get("file_size_bytes", 0),
        total_pages=doc.get("total_pages", 0),
        total_chunks=doc.get("total_chunks", 0),
        embedding_model=doc.get("embedding_model", ""),
        vector_collection=doc.get("vector_collection", ""),
        status=doc.get("status", "ready"),
    )


@router.get("/documents/{filename}/preview", tags=["Documents"])
async def preview_document(filename: str):
    """Serve the raw PDF file for inline preview."""
    filepath = os.path.join(config.UPLOAD_FOLDER, filename)
    if not os.path.exists(filepath):
        # Try without spaces
        sanitized = filename.replace(" ", "_")
        filepath = os.path.join(config.UPLOAD_FOLDER, sanitized)
    if not os.path.exists(filepath):
        raise HTTPException(status_code=404, detail=f"File '{filename}' not found.")
    return FileResponse(
        path=filepath,
        media_type="application/pdf",
        headers={"Content-Disposition": f"inline; filename={filename}"},
    )


@router.post("/documents/{filename}/reembed", tags=["Documents"])
async def reembed_document(
    filename: str,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Re-embed a document (delete old vectors + re-ingest)."""
    try:
        db_ops.update_document_status(filename, "reembedding")
        result = rag_service.reembed_document(filename)
        return {
            "success": True,
            "message": f"Re-embedded '{filename}': {result['chunks']} chunks.",
            **result,
        }
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        db_ops.update_document_status(filename, "error")
        logger.error(f"Re-embed failed for '{filename}': {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/documents/{filename}/rename", tags=["Documents"])
async def rename_document(
    filename: str,
    request: RenameDocumentRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Rename a document file and update the database record."""
    if not request.new_filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="New filename must end with .pdf")
    try:
        success = rag_service.rename_document(filename, request.new_filename)
        if not success:
            raise HTTPException(status_code=404, detail=f"Document '{filename}' not found.")
        return {"success": True, "old_filename": filename, "new_filename": request.new_filename}
    except Exception as e:
        logger.error(f"Rename failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/document/{filename}", response_model=DeleteDocumentResponse, tags=["Documents"])
async def delete_document(
    filename: str,
    rag_service: RAGService = Depends(get_rag_service),
):
    """
    Remove a document from the vector database, SQLite, and filesystem.
    No orphaned vectors remain after this operation.
    """
    try:
        deleted_chunks = rag_service.delete_document(filename)
        msg = f"Deleted '{filename}': {deleted_chunks} chunks removed from vector database and file removed from uploads folder."
        logger.info(msg)
        return DeleteDocumentResponse(success=True, message=msg, filename=filename)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"Delete failed for '{filename}': {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/reset", response_model=ResetResponse, tags=["System"])
async def reset_database(rag_service: RAGService = Depends(get_rag_service)):
    """⚠️ DANGER: Reset the entire vector database and all document records."""
    try:
        rag_service.reset_all()
        clear_uploads()
        logger.info("Vector database and uploads fully reset.")
        return ResetResponse(success=True, message="All documents deleted. Vector database has been reset.")
    except Exception as e:
        logger.error(f"Reset failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

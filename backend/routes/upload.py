"""
routes/upload.py
----------------
POST /upload — accepts a PDF file, runs the full ingestion pipeline.
"""

import logging
from fastapi import APIRouter, File, UploadFile, HTTPException, Depends

from models.schemas import UploadResponse
from services.rag_service import RAGService, get_rag_service
from services.document_service import save_upload
import database as db_ops

logger = logging.getLogger(__name__)
router = APIRouter()

MAX_FILE_SIZE_MB = 50
ALLOWED_TYPES = {"application/pdf", "application/x-pdf"}


@router.post("/upload", response_model=UploadResponse, tags=["Documents"])
async def upload_pdf(
    file: UploadFile = File(...),
    rag_service: RAGService = Depends(get_rag_service),
):
    """
    Upload a PDF and automatically index it for RAG.

    Pipeline:
    1. Validate file (PDF, size, non-empty)
    2. Check for duplicates
    3. Save to uploads folder
    4. Extract text, split into chunks
    5. Generate embeddings
    6. Store in ChromaDB + SQLite
    """
    # Validate filename
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided.")

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported. Please upload a .pdf file.",
        )

    # Read content
    content = await file.read()

    # Validate size
    size_mb = len(content) / (1024 * 1024)
    if size_mb > MAX_FILE_SIZE_MB:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({size_mb:.1f} MB). Maximum allowed: {MAX_FILE_SIZE_MB} MB.",
        )

    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    # Check for duplicate (by filename in DB)
    safe_name = file.filename.replace(" ", "_")
    existing = db_ops.get_document(safe_name)
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"A document named '{safe_name}' is already indexed. Delete it first or rename the file.",
        )

    try:
        # Save to disk
        filepath = save_upload(file.filename, content)

        # Run full RAG ingestion pipeline
        result = rag_service.ingest_pdf(filepath)

        logger.info(
            f"Upload complete: {result['filename']} — "
            f"{result['pages']} pages, {result['chunks']} chunks"
        )

        return UploadResponse(
            success=True,
            message=f"Successfully indexed '{result['filename']}' — {result['chunks']} chunks created.",
            filename=result["filename"],
            pages=result["pages"],
            chunks=result["chunks"],
            document_id=result.get("document_id"),
        )

    except HTTPException:
        raise
    except FileNotFoundError as e:
        raise HTTPException(status_code=500, detail=f"File system error: {str(e)}")
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Upload failed for '{file.filename}': {e}", exc_info=True)
        raise HTTPException(
            status_code=500,
            detail=f"Embedding creation failed: {str(e)}",
        )

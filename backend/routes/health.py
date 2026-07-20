"""
routes/health.py
----------------
GET /health — checks backend, Ollama, and ChromaDB status.
"""

import logging
import httpx
from fastapi import APIRouter, Depends

from models.schemas import HealthResponse
from services.rag_service import RAGService, get_rag_service
import config

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/health", response_model=HealthResponse, tags=["System"])
async def health_check(rag_service: RAGService = Depends(get_rag_service)):
    """
    Check the health of all system components.
    
    Returns the status of:
    - Backend server (always true if this endpoint responds)
    - Ollama server connectivity
    - ChromaDB vector database
    - Current model being used
    """
    # Check Ollama
    ollama_ok = False
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{config.OLLAMA_BASE_URL}/api/tags")
            ollama_ok = resp.status_code == 200
    except Exception as e:
        logger.warning(f"Ollama health check failed: {e}")

    # Check ChromaDB
    vector_db_ok = False
    vector_db_count = 0
    try:
        vector_db_count = rag_service.get_vector_db_count()
        vector_db_ok = True
    except Exception as e:
        logger.warning(f"ChromaDB health check failed: {e}")

    overall = "ok" if (ollama_ok and vector_db_ok) else "degraded"
    messages = []
    if not ollama_ok:
        messages.append("Ollama not reachable — run 'ollama serve'")
    if not vector_db_ok:
        messages.append("ChromaDB not accessible")
    if not messages:
        messages.append("All systems operational")

    return HealthResponse(
        status=overall,
        backend=True,
        ollama=ollama_ok,
        vector_db=vector_db_ok,
        model=config.OLLAMA_MODEL,
        vector_db_count=vector_db_count,
        message=" | ".join(messages),
    )

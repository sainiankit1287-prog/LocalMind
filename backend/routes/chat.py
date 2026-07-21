"""
routes/chat.py
--------------
POST /chat          — RAG Q&A (backward-compatible)
POST /chat/stream   — Streaming chat with session support (new)
POST /chat/normal   — Direct LLM without retrieval (new)
"""

import logging
import json
import uuid
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse

from models.schemas import (
    ChatRequest, ChatResponse, SourceDocument,
    StreamChatRequest,
)
from services.rag_service import RAGService, get_rag_service
import database as db_ops

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/chat", response_model=ChatResponse, tags=["Chat"])
async def chat(
    request: ChatRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """
    Ask a question using the RAG pipeline (backward-compatible endpoint).
    Returns a complete answer with source citations.
    """
    if not request.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    try:
        history = []
        if request.session_id:
            history = db_ops.get_recent_messages(request.session_id)

        result = rag_service.answer_question(
            question=request.question,
            top_k=request.top_k,
            model=request.model,
            history=history,
            session_id=request.session_id,
        )

        sources = [
            SourceDocument(
                content=src["content"],
                source_file=src["source_file"],
                page=src.get("page"),
                similarity_score=src["similarity_score"],
                confidence_score=src.get("confidence_score"),
                rank=src["rank"],
                chunk_id=src.get("chunk_id"),
                chunk_index=src.get("chunk_index"),
                section_number=src.get("section_number"),
                section_heading=src.get("section_heading"),
                source_location=src.get("source_location"),
                merged_chunk_ids=src.get("merged_chunk_ids", []),
                is_merged=src.get("is_merged", False),
            )
            for src in result["sources"]
        ]

        return ChatResponse(
            answer=result["answer"],
            sources=sources,
            model=result["model"],
            question=result["question"],
        )

    except ConnectionError as e:
        raise HTTPException(status_code=503, detail=f"Ollama is not running: {str(e)}")
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        logger.error(f"Chat error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Answer generation failed: {str(e)}")


@router.post("/chat/stream", tags=["Chat"])
async def chat_stream(
    request: StreamChatRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """
    Streaming chat endpoint with session support.

    Yields SSE events:
      - {type: "mode", mode: "rag"|"normal"}
      - {type: "sources", sources: [...]}   (RAG mode only)
      - {type: "token", token: "..."}        (one per token)
      - {type: "done", session_id: "..."}
      - {type: "error", message: "..."}
    """
    if not request.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    # Ensure session exists
    session_id = request.session_id
    if session_id:
        session = db_ops.get_session(session_id)
        if not session:
            # Session was deleted or invalid — create new one
            session_id = str(uuid.uuid4())
            db_ops.create_session(session_id, title="New Chat", mode=request.mode)
    else:
        session_id = str(uuid.uuid4())
        db_ops.create_session(session_id, title="New Chat", mode=request.mode)

    def generate():
        try:
            yield from rag_service.stream_answer(
                question=request.message,
                mode=request.mode,
                session_id=session_id,
                model=request.model,
                top_k=request.top_k,
            )
        except Exception as e:
            logger.error(f"Stream generation error: {e}", exc_info=True)
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
            "X-Session-Id": session_id,
        },
    )


@router.post("/chat/normal", tags=["Chat"])
async def chat_normal(
    request: StreamChatRequest,
    rag_service: RAGService = Depends(get_rag_service),
):
    """Normal LLM chat without document retrieval (non-streaming)."""
    if not request.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    try:
        history = []
        if request.session_id:
            history = db_ops.get_recent_messages(request.session_id)

        result = rag_service.answer_normal(
            question=request.message,
            history=history,
            model=request.model,
        )
        return result
    except Exception as e:
        logger.error(f"Normal chat error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e))

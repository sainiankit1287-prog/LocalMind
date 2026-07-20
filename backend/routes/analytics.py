"""
routes/analytics.py
-------------------
GET /analytics — aggregate statistics dashboard
"""

import logging
from fastapi import APIRouter
from models.schemas import AnalyticsResponse
import database as db_ops

logger = logging.getLogger(__name__)
router = APIRouter(tags=["System"])


@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics():
    """Return aggregate statistics for the analytics dashboard."""
    try:
        data = db_ops.get_analytics()
        return AnalyticsResponse(
            total_documents=data.get("total_documents", 0),
            total_pages=data.get("total_pages", 0),
            total_chunks=data.get("total_chunks", 0),
            total_size_bytes=data.get("total_size_bytes", 0),
            total_sessions=data.get("total_sessions", 0),
            total_messages=data.get("total_messages", 0),
            messages_today=data.get("messages_today", 0),
            top_documents=data.get("top_documents", []),
            embedding_models=data.get("embedding_models", []),
        )
    except Exception as e:
        logger.error(f"Analytics error: {e}", exc_info=True)
        return AnalyticsResponse(
            total_documents=0, total_pages=0, total_chunks=0,
            total_size_bytes=0, total_sessions=0, total_messages=0,
            messages_today=0, top_documents=[], embedding_models=[],
        )

"""
app.py
------
FastAPI application entry point.
"""

import logging
import sys
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes import health, upload, chat, documents
from routes import sessions, chunks, models as models_router, analytics
from services.rag_service import init_rag_service
import database
import config

# ─── Logging Setup ──────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    handlers=[logging.StreamHandler(sys.stdout)],
)
logger = logging.getLogger(__name__)


# ─── Application Lifespan ───────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("=" * 60)
    logger.info("  RAG AI Assistant — Backend Starting")
    logger.info("=" * 60)
    logger.info(f"  Ollama model  : {config.OLLAMA_MODEL}")
    logger.info(f"  Embed model   : {config.EMBEDDING_MODEL}")
    logger.info(f"  ChromaDB path : {config.CHROMA_PATH}")
    logger.info(f"  Upload folder : {config.UPLOAD_FOLDER}")
    logger.info(f"  Database      : {config.DB_PATH}")
    logger.info("=" * 60)

    # Initialize SQLite
    try:
        database.init_db()
        logger.info("✓ SQLite database initialized")
    except Exception as e:
        logger.error(f"✗ Database init failed: {e}")

    # Initialize RAG service
    try:
        init_rag_service()
        logger.info("✓ RAG Service initialized successfully")
    except Exception as e:
        logger.error(f"✗ RAG Service failed to initialize: {e}")
        logger.error("  The server will start, but /chat and /upload will fail.")

    yield

    logger.info("Backend shutting down.")


# ─── FastAPI App ────────────────────────────────────────────────────────────

app = FastAPI(
    title="RAG AI Assistant",
    description=(
        "A production-quality AI assistant with hybrid chat modes, "
        "long-term conversation memory, and complete document management. "
        "100% local — no cloud, no internet required after setup."
    ),
    version="2.0.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)


# ─── CORS ───────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Routes ─────────────────────────────────────────────────────────────────

app.include_router(health.router)
app.include_router(upload.router)
app.include_router(chat.router)
app.include_router(documents.router)
app.include_router(sessions.router)
app.include_router(chunks.router)
app.include_router(models_router.router)
app.include_router(analytics.router)


# ─── Root ───────────────────────────────────────────────────────────────────

@app.get("/", tags=["System"])
async def root():
    return {
        "name": "RAG AI Assistant",
        "version": "2.0.0",
        "status": "running",
        "docs": "/docs",
        "health": "/health",
        "privacy": "All processing is local. No data leaves your machine.",
    }


# ─── Dev Server Entry Point ─────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app:app",
        host=config.HOST,
        port=config.PORT,
        reload=True,
        log_level="info",
    )

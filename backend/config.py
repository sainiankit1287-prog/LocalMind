"""
config.py
---------
Central configuration for the Local AI PDF Assistant backend.
All settings are loaded from environment variables with sensible defaults.
"""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env file if present
load_dotenv()

# ─── Paths ────────────────────────────────────────────────────────────────────
BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR.parent / "data"

# Directory where uploaded PDFs are saved
UPLOAD_FOLDER: str = os.getenv("UPLOAD_FOLDER", str(BASE_DIR / "uploads"))

# Directory where ChromaDB persists its vector index
CHROMA_PATH: str = os.getenv("CHROMA_PATH", str(DATA_DIR / "vector_store"))

# ChromaDB collection name
CHROMA_COLLECTION: str = os.getenv("CHROMA_COLLECTION", "pdf_documents")

# SQLite database file path
DB_PATH: str = os.getenv("DB_PATH", str(BASE_DIR / "ragsystem.db"))

# ─── Model Settings ───────────────────────────────────────────────────────────
# The local Ollama model used for answer generation
OLLAMA_MODEL: str = os.getenv("OLLAMA_MODEL", "gemma:2b")

# Ollama server URL
OLLAMA_BASE_URL: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")

# Ollama context window size (tokens)
OLLAMA_NUM_CTX: int = int(os.getenv("OLLAMA_NUM_CTX", "8192"))


# Sentence-Transformers model used for creating embeddings (runs locally, no internet needed)
EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2")

# ─── RAG Settings ─────────────────────────────────────────────────────────────
# How many document chunks to retrieve for each question (final count after pipeline)
RETRIEVAL_TOP_K: int = int(os.getenv("RETRIEVAL_TOP_K", "10"))
RETRIEVAL_FINAL_K: int = int(os.getenv("RETRIEVAL_FINAL_K", "10"))
RETRIEVAL_CANDIDATE_K: int = int(os.getenv("RETRIEVAL_CANDIDATE_K", "50"))

# Text splitter chunk size (characters).
# 1,200 characters keeps definitions, bullets, and short examples together while
# still producing precise retrieval units.
CHUNK_SIZE: int = int(os.getenv("CHUNK_SIZE", "1200"))

# Text splitter chunk overlap (characters)
CHUNK_OVERLAP: int = int(os.getenv("CHUNK_OVERLAP", "240"))

# Retrieval pipeline tuning
# Lower floor allows more chunks through after re-ranking score blending
SIMILARITY_THRESHOLD: float = float(os.getenv("SIMILARITY_THRESHOLD", "0.20"))
DUPLICATE_JACCARD_THRESHOLD: float = float(os.getenv("DUPLICATE_JACCARD_THRESHOLD", "0.85"))
HYBRID_VECTOR_WEIGHT: float = float(os.getenv("HYBRID_VECTOR_WEIGHT", "0.7"))
# Higher lambda = favor relevance over diversity → more complete answers
MMR_LAMBDA: float = float(os.getenv("MMR_LAMBDA", "0.7"))
# Increased budget to support large PDFs with many retrieved chunks
MAX_CONTEXT_CHARS: int = int(os.getenv("MAX_CONTEXT_CHARS", "24000"))
ENABLE_HYBRID: bool = os.getenv("ENABLE_HYBRID", "true").lower() == "true"
ENABLE_RERANK: bool = os.getenv("ENABLE_RERANK", "true").lower() == "true"
RERANK_MODEL: str = os.getenv("RERANK_MODEL", "cross-encoder/ms-marco-MiniLM-L-6-v2")
RETRIEVAL_CACHE_TTL: int = int(os.getenv("RETRIEVAL_CACHE_TTL", "300"))
BM25_CACHE_TTL: int = int(os.getenv("BM25_CACHE_TTL", "600"))
DEBUG_RAG: bool = os.getenv("DEBUG_RAG", "false").lower() == "true"

# ─── LLM Settings ────────────────────────────────────────────────────────────
TEMPERATURE: float = float(os.getenv("TEMPERATURE", "0.1"))
TOP_P: float = float(os.getenv("TOP_P", "0.9"))
MAX_TOKENS: int = int(os.getenv("MAX_TOKENS", "3072"))
# Penalizes recently generated tokens — fixes repetition loops (e.g. 'Sure, here's...' x5)
# Range: 1.0 = no penalty, 1.1-1.3 = light, 1.5+ = aggressive. 1.3 is safe for all models.
REPEAT_PENALTY: float = float(os.getenv("REPEAT_PENALTY", "1.3"))
# How many recent tokens to scan for repetition (0 = disabled, 64 is a good default)
REPEAT_LAST_N: int = int(os.getenv("REPEAT_LAST_N", "64"))

# Recent messages to include for multi-turn context
# Reduced to prevent chat history from displacing document context in the LLM prompt
CONTEXT_WINDOW_MESSAGES: int = int(os.getenv("CONTEXT_WINDOW_MESSAGES", "8"))

# ─── Server Settings ──────────────────────────────────────────────────────────
HOST: str = os.getenv("HOST", "0.0.0.0")
PORT: int = int(os.getenv("PORT", "8000"))

# Allowed CORS origins (frontend dev server)
CORS_ORIGINS: list[str] = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
).split(",")

# Ensure required folders exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(CHROMA_PATH, exist_ok=True)

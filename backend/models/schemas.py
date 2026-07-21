"""
schemas.py
----------
Pydantic request/response models for the FastAPI backend.
"""

from pydantic import BaseModel, Field
from typing import Optional, List, Any, Literal
from datetime import datetime


# ─── Chat Modes ───────────────────────────────────────────────────────────────

ChatMode = Literal["normal", "rag", "auto"]


# ─── Request Models ───────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    """Request body for the /chat endpoint (backward-compatible)."""
    question: str = Field(..., min_length=1, description="The question to ask about your documents")
    top_k: int = Field(default=10, ge=1, le=30, description="Number of document chunks to retrieve")
    model: Optional[str] = Field(default=None, description="Override Ollama model for this request")
    session_id: Optional[str] = Field(default=None, description="Session ID for conversation memory")


class StreamChatRequest(BaseModel):
    """Request body for POST /chat/stream endpoint."""
    message: str = Field(..., min_length=1)
    session_id: Optional[str] = Field(default=None, description="Session ID; creates one if absent")
    mode: ChatMode = Field(default="auto", description="normal | rag | auto")
    model: Optional[str] = None
    top_k: int = Field(default=10, ge=1, le=30)


class CreateSessionRequest(BaseModel):
    title: str = Field(default="New Chat", max_length=120)
    mode: ChatMode = Field(default="auto")


class UpdateSessionRequest(BaseModel):
    title: Optional[str] = Field(default=None, max_length=120)
    mode: Optional[ChatMode] = None
    is_archived: Optional[bool] = None
    is_pinned: Optional[bool] = None
    is_favorite: Optional[bool] = None


class RenameDocumentRequest(BaseModel):
    new_filename: str = Field(..., min_length=1)


# ─── Source / Citation ────────────────────────────────────────────────────────

class SourceDocument(BaseModel):
    """A retrieved document chunk used as context for an answer."""
    content: str
    source_file: str
    page: Optional[int] = None
    similarity_score: float
    confidence_score: Optional[float] = None
    rank: int
    chunk_id: Optional[str] = None
    chunk_index: Optional[int] = None
    section_number: Optional[str] = None
    section_heading: Optional[str] = None
    source_location: Optional[str] = None
    merged_chunk_ids: List[str] = Field(default_factory=list)
    is_merged: bool = False


# ─── Chat Response Models ─────────────────────────────────────────────────────

class ChatResponse(BaseModel):
    """Response from the /chat endpoint (backward-compatible)."""
    answer: str
    sources: List[SourceDocument]
    model: str
    question: str


class ChatMessageResponse(BaseModel):
    """A single message in a session."""
    id: str
    session_id: str
    role: str
    content: str
    sources: List[SourceDocument] = []
    mode_used: str = ""
    model: str = ""
    tokens: int = 0
    created_at: str


# ─── Session Models ───────────────────────────────────────────────────────────

class ChatSessionResponse(BaseModel):
    """A chat session (summary)."""
    id: str
    title: str
    created_at: str
    updated_at: str
    mode: str
    is_archived: bool
    is_pinned: bool
    is_favorite: bool
    message_count: int


class SessionWithMessages(ChatSessionResponse):
    """A session with its full message history."""
    messages: List[ChatMessageResponse] = []


# ─── Upload Models ────────────────────────────────────────────────────────────

class UploadResponse(BaseModel):
    """Response from the /upload endpoint."""
    success: bool
    message: str
    filename: str
    pages: int
    chunks: int
    document_id: Optional[str] = None


# ─── Document Models ──────────────────────────────────────────────────────────

class DocumentInfo(BaseModel):
    """Basic metadata for a single uploaded document (backward-compatible)."""
    filename: str
    chunks: int
    source: str


class DocumentDetail(BaseModel):
    """Full metadata for a document (new)."""
    id: str
    filename: str
    original_filename: str
    upload_timestamp: str
    file_size_bytes: int
    total_pages: int
    total_chunks: int
    embedding_model: str
    vector_collection: str
    status: str


class DocumentsResponse(BaseModel):
    """Response from the GET /documents endpoint (backward-compatible)."""
    documents: List[DocumentInfo]
    total_chunks: int


class DocumentsDetailResponse(BaseModel):
    """Extended response with full document metadata."""
    documents: List[DocumentDetail]
    total_chunks: int
    total_documents: int


# ─── Chunk Models ─────────────────────────────────────────────────────────────

class ChunkResponse(BaseModel):
    id: str
    document_id: str
    document_filename: str
    chunk_index: int
    content: str
    page_number: int
    content_length: int
    token_count: int = 0
    embedding_status: str = "embedded"
    embedding_model: str
    created_at: str


class UpdateChunkRequest(BaseModel):
    content: str = Field(..., min_length=1)


class ReembedChunksRequest(BaseModel):
    chunk_ids: List[str] = Field(..., min_length=1)


class ReembedResponse(BaseModel):
    success: bool
    chunk_id: Optional[str] = None
    embedding_model: Optional[str] = None
    message: str = ""


class BulkReembedResponse(BaseModel):
    success: List[str]
    failed: List[dict]


class ChunksListResponse(BaseModel):
    chunks: List[ChunkResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


# ─── Health & System ──────────────────────────────────────────────────────────

class HealthResponse(BaseModel):
    """Response from the GET /health endpoint."""
    status: str
    backend: bool
    ollama: bool
    vector_db: bool
    model: str
    vector_db_count: int
    message: str


class OllamaModel(BaseModel):
    name: str
    size: Optional[int] = None
    family: Optional[str] = None
    modified_at: Optional[str] = None


class ModelsResponse(BaseModel):
    models: List[OllamaModel]
    default_model: str


# ─── Analytics ────────────────────────────────────────────────────────────────

class AnalyticsResponse(BaseModel):
    total_documents: int
    total_pages: int
    total_chunks: int
    total_size_bytes: int
    total_sessions: int
    total_messages: int
    messages_today: int
    top_documents: List[dict]
    embedding_models: List[dict]


# ─── Reset / Delete ───────────────────────────────────────────────────────────

class ResetResponse(BaseModel):
    """Response from the DELETE /reset endpoint."""
    success: bool
    message: str


class DeleteDocumentResponse(BaseModel):
    """Response from the DELETE /document/{filename} endpoint."""
    success: bool
    message: str
    filename: str


class DeleteChunkResponse(BaseModel):
    success: bool
    message: str
    chunk_id: str


class ErrorResponse(BaseModel):
    """Standard error response."""
    error: str
    detail: Optional[str] = None

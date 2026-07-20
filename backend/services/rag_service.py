"""
rag_service.py
--------------
Business logic layer for the RAG pipeline.

Extends the original service with:
  - Persistent document metadata (SQLite via database.py)
  - Multi-turn conversation history support
  - Normal (LLM-only) chat mode
  - Auto mode (intent classification)
  - Streaming answer generation
  - Single-chunk deletion
"""

import logging
import uuid
import os
from pathlib import Path
from typing import List, Dict, Any, Optional, Generator

from langchain_core.messages import HumanMessage, SystemMessage, AIMessage
from langchain_ollama import ChatOllama

from rag import (
    EmbeddingManager,
    VectorStore,
    RAGRetriever,
    load_pdf,
    split_documents,
)
from services.retrieval_pipeline import (
    RetrievalPipeline,
    RAG_SYSTEM_PROMPT,
    RAG_USER_PROMPT_TEMPLATE,
    build_context_string,
    format_sources,
    format_history_summary,
    build_retrieval_query,
    estimate_tokens,
)
import config
import database as db_ops

logger = logging.getLogger(__name__)


# ─── Intent Keywords for Auto Mode ────────────────────────────────────────────

RAG_TRIGGER_KEYWORDS = [
    "document", "pdf", "file", "chapter", "section", "page", "says", "according",
    "mentions", "states", "wrote", "written", "text", "passage", "paragraph",
    "discuss", "explain what", "what does", "summarize", "summary",
    "uploaded", "report", "paper", "article", "content",
]

NORMAL_TRIGGER_KEYWORDS = [
    "code", "python", "javascript", "program", "function", "algorithm",
    "math", "calculate", "compute", "solve", "proof",
    "joke", "poem", "story", "write", "create", "generate",
    "hello", "hi", "how are", "who are you", "what are you",
    "weather", "time", "date", "news",
]

# ─── Citations Formatter Helper ────────────────────────────────────────────────

# DEPRECATED — This function is retained for reference but is NOT called anywhere
# in the active codebase. Citation metadata is returned in the 'sources' key of
# the API response and rendered by the UI's collapsible Sources panel. Baking
# citations directly into the answer text was removed to keep the answer bubble
# clean of internal metadata (chunk IDs, scores, page numbers).
def append_citations_to_answer(answer: str, retrieved_docs: List[Dict[str, Any]]) -> str:
    """(Deprecated) Append citation text to the bottom of an answer string.

    Do not call this function. Use the 'sources' key in the API response instead.
    """
    if not retrieved_docs:
        return answer
    
    unique_citations = []
    seen = set()
    for doc in retrieved_docs:
        meta = doc.get("metadata", {})
        source = meta.get("source_file", "unknown")
        page = meta.get("page")
        page_num = int(page) + 1 if page is not None and str(page).isdigit() else page
        chunk_id = doc.get("id", "unknown")
        score = doc.get("similarity_score", 0)
        confidence = round(min(100.0, max(0.0, score * 100)), 1)
        
        key = (source, page_num, chunk_id[:12])
        if key not in seen:
            seen.add(key)
            unique_citations.append(
                f"• {source} – Page {page_num} (Chunk ID: {chunk_id[:12]}, Confidence: {confidence}%)"
            )
            
    if not unique_citations:
        return answer
        
    citations_text = "\n\nSources:\n" + "\n".join(unique_citations)
    if "Sources:" not in answer:
        return answer.strip() + citations_text
    return answer


class RAGService:
    """
    Singleton service that owns all RAG components.

    Lifecycle:
      - Created once during FastAPI startup (lifespan event in app.py)
      - Shared across all request handlers via FastAPI dependency injection
    """

    def __init__(self):
        """Initialize all RAG components. Called once at startup."""
        logger.info("Initializing RAG Service...")

        self.embedding_manager = EmbeddingManager(model_name=config.EMBEDDING_MODEL)
        self.vector_store = VectorStore(
            collection_name=config.CHROMA_COLLECTION,
            persist_directory=config.CHROMA_PATH,
        )
        self.retriever = RAGRetriever(
            vector_store=self.vector_store,
            embedding_manager=self.embedding_manager,
        )
        self.retrieval_pipeline = RetrievalPipeline(
            vector_store=self.vector_store,
            embedding_manager=self.embedding_manager,
        )
        # Session memory: session_id -> {topic, chunk_ids, last_query}
        self._session_memory: Dict[str, Dict[str, Any]] = {}

        logger.info("RAG Service ready.")

    # ─── Ingestion ──────────────────────────────────────────────────────────

    def ingest_pdf(self, filepath: str) -> Dict[str, Any]:
        """
        Full ingestion pipeline for a single PDF file.

        Steps:
          1. Load PDF pages
          2. Split into chunks
          3. Generate embeddings
          4. Store in ChromaDB
          5. Write document + chunk records to SQLite
        """
        path = Path(filepath)
        filename = path.name
        file_size = path.stat().st_size if path.exists() else 0

        # Step 1: Load
        documents = load_pdf(filepath)
        pages = len(documents)

        # Step 2: Split
        chunks = split_documents(documents)

        # Step 3: Embed
        texts = [doc.page_content for doc in chunks]
        embeddings = self.embedding_manager.generate_embeddings(texts)

        # Step 4: Store in ChromaDB
        self.vector_store.add_documents(chunks, embeddings)

        # Get the IDs that were just added (by source_file)
        try:
            results = self.vector_store.collection.get(
                where={"source_file": filename},
                include=["metadatas"],
            )
            chroma_ids = results.get("ids", [])
            metas = results.get("metadatas", [])
        except Exception:
            chroma_ids = []
            metas = []

        # Step 5: Persist to SQLite
        doc_id = str(uuid.uuid4())
        try:
            db_ops.insert_document(
                doc_id=doc_id,
                filename=filename,
                original_filename=filename,
                file_size_bytes=file_size,
                total_pages=pages,
                total_chunks=len(chunks),
                embedding_model=config.EMBEDDING_MODEL,
                vector_collection=config.CHROMA_COLLECTION,
                status="ready",
            )

            # Write chunk records
            chunk_records = []
            for i, (cid, meta) in enumerate(zip(chroma_ids, metas)):
                content = texts[i] if i < len(texts) else ""
                chunk_records.append({
                    "id": cid,
                    "document_id": doc_id,
                    "chunk_index": i,
                    "content": content,
                    "page_number": int(meta.get("page", 0)) if meta else 0,
                    "content_length": len(content),
                    "token_count": estimate_tokens(content),
                    "embedding_status": "embedded",
                    "embedding_model": config.EMBEDDING_MODEL,
                })
            if chunk_records:
                db_ops.insert_chunks(chunk_records)

        except Exception as e:
            logger.warning(f"SQLite write failed for {filename}: {e}")

        self.retrieval_pipeline.invalidate_caches()

        logger.info(f"Ingested '{filepath}': {pages} pages → {len(chunks)} chunks")
        return {
            "filename": filename,
            "pages": pages,
            "chunks": len(chunks),
            "document_id": doc_id,
        }

    # ─── Retrieval ─────────────────────────────────────────────────────────

    def _get_session_memory(self, session_id: Optional[str]) -> Dict[str, Any]:
        if not session_id:
            return {}
        return self._session_memory.get(session_id, {})

    def _update_session_memory(
        self,
        session_id: Optional[str],
        question: str,
        chunk_ids: List[str],
    ):
        if not session_id:
            return
        self._session_memory[session_id] = {
            "last_query": question,
            "chunk_ids": chunk_ids,
            "updated_at": __import__("time").time(),
        }

    def retrieve_for_question(
        self,
        question: str,
        top_k: int = config.RETRIEVAL_FINAL_K,
        history: Optional[List[Dict]] = None,
        session_id: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Run the enhanced retrieval pipeline."""
        memory = self._get_session_memory(session_id)
        cached_ids = memory.get("chunk_ids")

        # Only reuse cached chunks for short pronoun-heavy follow-ups (≤5 words).
        # Any question longer than 5 words likely introduces a new topic and needs fresh retrieval.
        q_lower = question.lower()
        is_follow_up = len(question.split()) <= 5 and any(
            w in q_lower for w in ("its", "it", "this", "that", "they", "above", "also", "more")
        )
        if not is_follow_up:
            cached_ids = None

        return self.retrieval_pipeline.retrieve(
            query=question,
            top_k=top_k,
            history=history,
            cached_chunk_ids=cached_ids,
        )

    def _generate_rag_answer(
        self,
        question: str,
        retrieved_docs: List[Dict[str, Any]],
        model: str,
        history: Optional[List[Dict]] = None,
    ) -> str:
        """Generate answer using optimized RAG prompts and full context."""
        if not retrieved_docs:
            messages = [
                SystemMessage(content="You are a helpful AI assistant."),
                HumanMessage(content=question),
            ]
        else:
            context = build_context_string(retrieved_docs)
            user_prompt = RAG_USER_PROMPT_TEMPLATE.format(
                context=context,
                question=question,
                num_chunks=len(retrieved_docs),
            )
            messages = [
                SystemMessage(content=RAG_SYSTEM_PROMPT),
            ]
            if history:
                for msg in history[-config.CONTEXT_WINDOW_MESSAGES:]:
                    if msg.get("role") == "user":
                        messages.append(HumanMessage(content=msg["content"]))
                    elif msg.get("role") == "assistant":
                        messages.append(AIMessage(content=msg["content"]))
            messages.append(HumanMessage(content=user_prompt))

        llm = ChatOllama(
            model=model,
            temperature=config.TEMPERATURE,
            base_url=config.OLLAMA_BASE_URL,
            num_ctx=config.OLLAMA_NUM_CTX,
            num_predict=config.MAX_TOKENS,
            top_p=config.TOP_P,
            repeat_penalty=config.REPEAT_PENALTY,
            repeat_last_n=config.REPEAT_LAST_N,
        )
        response = llm.invoke(messages)
        return response.content

    # ─── Query Classification ────────────────────────────────────────────────

    def classify_query(self, query: str) -> str:
        """
        Determine whether a query should use RAG or normal LLM.

        Returns 'rag' or 'normal'.
        Simple keyword-based classification — fast, no additional LLM call.
        """
        q_lower = query.lower()

        # If no documents are indexed, always use normal mode
        if self.vector_store.count() == 0:
            return "normal"

        rag_score = sum(1 for kw in RAG_TRIGGER_KEYWORDS if kw in q_lower)
        normal_score = sum(1 for kw in NORMAL_TRIGGER_KEYWORDS if kw in q_lower)

        if rag_score > normal_score:
            return "rag"
        if normal_score > rag_score:
            return "normal"

        # Default: use RAG if docs are available
        return "rag"

    # ─── Normal Chat (LLM only) ─────────────────────────────────────────────

    def answer_normal(
        self,
        question: str,
        history: Optional[List[Dict]] = None,
        model: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Answer using only the LLM — no document retrieval.
        Supports multi-turn conversation via history.
        """
        used_model = model or config.OLLAMA_MODEL

        messages = [
            SystemMessage(content=(
                "You are a helpful, knowledgeable, and friendly AI assistant. "
                "Engage naturally in conversation. Use markdown formatting when helpful. "
                "Be concise but thorough."
            ))
        ]

        # Add conversation history
        if history:
            for msg in history[-config.CONTEXT_WINDOW_MESSAGES:]:
                if msg["role"] == "user":
                    messages.append(HumanMessage(content=msg["content"]))
                elif msg["role"] == "assistant":
                    messages.append(AIMessage(content=msg["content"]))

        messages.append(HumanMessage(content=question))

        try:
            llm = ChatOllama(
                model=used_model,
                temperature=config.TEMPERATURE,
                base_url=config.OLLAMA_BASE_URL,
                num_ctx=config.OLLAMA_NUM_CTX,
                num_predict=config.MAX_TOKENS,
                top_p=config.TOP_P,
                repeat_penalty=config.REPEAT_PENALTY,
                repeat_last_n=config.REPEAT_LAST_N,
            )
            response = llm.invoke(messages)
            return {
                "answer": response.content,
                "sources": [],
                "model": used_model,
                "question": question,
                "mode_used": "normal",
            }
        except Exception as e:
            logger.error(f"Normal chat error: {e}")
            raise

    # ─── RAG Chat ─────────────────────────────────────────────────────────

    def answer_question(
        self,
        question: str,
        top_k: int = config.RETRIEVAL_FINAL_K,
        model: Optional[str] = None,
        history: Optional[List[Dict]] = None,
        session_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Full RAG pipeline: retrieve + generate with optional history context.
        """
        used_model = model or config.OLLAMA_MODEL

        if self.vector_store.count() == 0:
            retrieved_docs = []
        else:
            retrieved_docs = self.retrieve_for_question(
                question=question,
                top_k=top_k,
                history=history,
                session_id=session_id,
            )

        answer = self._generate_rag_answer(
            question=question,
            retrieved_docs=retrieved_docs,
            model=used_model,
            history=history,
        )

        sources = format_sources(retrieved_docs)
        # Note: citations are NOT baked into answer text — sources are returned
        # separately in the 'sources' key and displayed via the UI's Sources panel.

        if session_id and retrieved_docs:
            self._update_session_memory(
                session_id,
                question,
                [d["id"] for d in retrieved_docs],
            )

        return {
            "answer": answer,
            "sources": sources,
            "model": used_model,
            "question": question,
            "mode_used": "rag",
        }

    # ─── Auto Mode ──────────────────────────────────────────────────────────

    def answer_auto(
        self,
        question: str,
        top_k: int = config.RETRIEVAL_FINAL_K,
        model: Optional[str] = None,
        history: Optional[List[Dict]] = None,
    ) -> Dict[str, Any]:
        """
        Automatically select normal or RAG mode based on the query.
        """
        mode = self.classify_query(question)
        if mode == "normal":
            return self.answer_normal(question, history=history, model=model)
        else:
            return self.answer_question(question, top_k=top_k, model=model, history=history)

    # ─── Streaming Answer ───────────────────────────────────────────────────

    def stream_answer(
        self,
        question: str,
        mode: str = "auto",
        session_id: Optional[str] = None,
        model: Optional[str] = None,
        top_k: int = config.RETRIEVAL_FINAL_K,
    ) -> Generator[str, None, None]:
        """
        Generator that yields SSE-formatted strings.

        Yields:
          data: {"type": "mode", "mode": "rag"}\n\n
          data: {"type": "sources", "sources": [...]}\n\n
          data: {"type": "token", "token": "Hello"}\n\n
          data: {"type": "done", "session_id": "..."}\n\n
          data: {"type": "error", "message": "..."}\n\n
        """
        import json

        used_model = model or config.OLLAMA_MODEL

        # Load history if session provided
        history = []
        if session_id:
            try:
                history = db_ops.get_recent_messages(session_id, count=config.CONTEXT_WINDOW_MESSAGES)
            except Exception as e:
                logger.warning(f"Could not load session history: {e}")

        # Determine actual mode
        actual_mode = mode
        if mode == "auto":
            actual_mode = self.classify_query(question)

        yield f"data: {json.dumps({'type': 'mode', 'mode': actual_mode})}\n\n"

        # For RAG mode — retrieve sources first
        sources = []
        retrieved_docs = []
        if actual_mode == "rag" and self.vector_store.count() > 0:
            try:
                retrieved_docs = self.retrieve_for_question(
                    question=question,
                    top_k=top_k,
                    history=history,
                    session_id=session_id,
                )
                sources = format_sources(retrieved_docs)
                yield f"data: {json.dumps({'type': 'sources', 'sources': sources})}\n\n"
            except Exception as e:
                logger.error(f"Retrieval error in stream: {e}")
                actual_mode = "normal"  # Fall back to normal

        # Build LLM messages
        messages = self._build_messages(question, actual_mode, retrieved_docs, history)

        # Stream tokens
        full_response = ""
        try:
            llm = ChatOllama(
                model=used_model,
                temperature=config.TEMPERATURE,
                base_url=config.OLLAMA_BASE_URL,
                num_ctx=config.OLLAMA_NUM_CTX,
                num_predict=config.MAX_TOKENS,
                top_p=config.TOP_P,
                repeat_penalty=config.REPEAT_PENALTY,
                repeat_last_n=config.REPEAT_LAST_N,
            )
            for chunk in llm.stream(messages):
                token = chunk.content
                if token:
                    full_response += token
                    yield f"data: {json.dumps({'type': 'token', 'token': token})}\n\n"

            # Sources are emitted separately via the SSE 'sources' event above.
            # Do NOT append citations as tokens — this would bake metadata into
            # the visible answer bubble in the chat UI.

        except Exception as e:
            logger.error(f"Stream error: {e}")
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
            return

        # Persist to DB
        new_session_id = session_id
        try:
            if session_id:
                # Save user message
                user_msg_id = str(uuid.uuid4())
                db_ops.insert_message(
                    message_id=user_msg_id,
                    session_id=session_id,
                    role="user",
                    content=question,
                    mode_used=mode,
                    model=used_model,
                )
                # Save assistant message
                ai_msg_id = str(uuid.uuid4())
                db_ops.insert_message(
                    message_id=ai_msg_id,
                    session_id=session_id,
                    role="assistant",
                    content=full_response,
                    sources=sources,
                    mode_used=actual_mode,
                    model=used_model,
                )

                # Auto-title the session on first message
                session = db_ops.get_session(session_id)
                if session and session.get("message_count", 0) <= 2:
                    title = question[:60] + ("..." if len(question) > 60 else "")
                    db_ops.update_session(session_id, title=title)

        except Exception as e:
            logger.warning(f"Failed to persist messages: {e}")

        if session_id and retrieved_docs:
            self._update_session_memory(
                session_id,
                question,
                [d["id"] for d in retrieved_docs],
            )

        yield f"data: {json.dumps({'type': 'done', 'session_id': new_session_id})}\n\n"

    def _build_messages(
        self,
        question: str,
        mode: str,
        retrieved_docs: List[Dict],
        history: List[Dict],
    ) -> List:
        """Build the LangChain message list for LLM invocation."""
        if mode == "rag" and retrieved_docs:
            context = build_context_string(retrieved_docs)
            user_content = RAG_USER_PROMPT_TEMPLATE.format(
                context=context,
                question=question,
                num_chunks=len(retrieved_docs),
            )
            system_prompt = RAG_SYSTEM_PROMPT
        else:
            system_prompt = (
                "You are a helpful, knowledgeable, and friendly AI assistant. "
                "Engage naturally in conversation. Use markdown formatting when helpful. "
                "Be concise but thorough. "
                "Start your answer immediately — never begin with 'Sure', 'Of course', "
                "'Certainly', 'Great question', or any similar filler preamble."
            )
            user_content = question

        messages = [SystemMessage(content=system_prompt)]

        # Inject only a limited window of history to prevent displacing document context
        for msg in history[-config.CONTEXT_WINDOW_MESSAGES:]:
            if msg["role"] == "user":
                messages.append(HumanMessage(content=msg["content"]))
            elif msg["role"] == "assistant":
                messages.append(AIMessage(content=msg["content"]))

        messages.append(HumanMessage(content=user_content))
        return messages

    # ─── Document Management ─────────────────────────────────────────────────

    def get_documents(self) -> Dict[str, Any]:
        """Return list of unique source files and chunk counts (backward-compatible)."""
        # Try DB first, fall back to ChromaDB scan
        try:
            db_docs = db_ops.list_documents()
            if db_docs:
                return {
                    "documents": [
                        {"filename": d["filename"], "chunks": d["total_chunks"], "source": d["filename"]}
                        for d in db_docs
                    ],
                    "total_chunks": self.vector_store.count(),
                }
        except Exception:
            pass

        # Fallback to ChromaDB scan
        sources = self.vector_store.get_unique_sources()
        return {"documents": sources, "total_chunks": self.vector_store.count()}

    def get_documents_detail(self) -> List[Dict[str, Any]]:
        """Return full document metadata list from SQLite."""
        try:
            return db_ops.list_documents()
        except Exception as e:
            logger.warning(f"get_documents_detail fallback: {e}")
            return []

    def delete_document(self, filename: str) -> int:
        """
        Atomically delete a document and all associated resources.
        Removes from: ChromaDB, SQLite chunks, SQLite document record, filesystem, and caches.
        """
        doc = db_ops.get_document(filename)
        if not doc:
            raise FileNotFoundError(f"Document '{filename}' not found in the database.")

        chunk_ids = db_ops.get_chunk_ids_for_document(doc["id"]) if doc else []

        from database import db
        from services.document_service import delete_upload

        deleted_chunks = 0
        with db() as conn:
            # 1. Delete SQLite record (cascade handles chunks)
            conn.execute("DELETE FROM documents WHERE filename=?", (filename,))

            # 2. Delete vectors from ChromaDB
            try:
                deleted_chunks = self.vector_store.delete_by_source(filename)
                if chunk_ids and deleted_chunks == 0:
                    self.vector_store.collection.delete(ids=chunk_ids)
                    deleted_chunks = len(chunk_ids)
            except Exception as e:
                logger.error(f"ChromaDB delete failed: {e}")
                raise RuntimeError(f"ChromaDB deletion failed, rolling back SQLite: {e}")

            # 3. Delete physical upload file
            try:
                delete_upload(filename)
            except Exception as e:
                logger.error(f"Filesystem delete failed for upload: {e}")
                raise RuntimeError(f"Filesystem delete failed, rolling back SQLite: {e}")

        # 4. Invalidate pipeline caches & memory sessions
        self.retrieval_pipeline.invalidate_caches(chunk_ids or None)
        self._session_memory.clear()

        return deleted_chunks

    def delete_chunk(self, chunk_id: str) -> bool:
        """
        Completely delete a single chunk from ChromaDB, SQLite, and caches.
        Updates parent document statistics.
        """
        chunk_record = db_ops.get_chunk(chunk_id)
        if not chunk_record:
            return False

        document_id = chunk_record.get("document_id")

        from database import db
        with db() as conn:
            # 1. Delete the SQLite chunk record
            conn.execute("DELETE FROM chunks WHERE id=?", (chunk_id,))

            # 2. Recalculate parent document stats
            if document_id:
                count = conn.execute(
                    "SELECT COUNT(*) FROM chunks WHERE document_id=?", (document_id,)
                ).fetchone()[0]
                conn.execute(
                    "UPDATE documents SET total_chunks=? WHERE id=?",
                    (count, document_id),
                )

            # 3. Delete from ChromaDB
            try:
                self.vector_store.collection.delete(ids=[chunk_id])
            except Exception as e:
                logger.error(f"ChromaDB chunk delete failed: {e}")
                raise RuntimeError(f"ChromaDB chunk deletion failed, rolling back SQLite: {e}")

        self.retrieval_pipeline.invalidate_caches([chunk_id])
        return True

    def update_chunk_content(self, chunk_id: str, new_content: str) -> Dict[str, Any]:
        """
        Edit a chunk's text content and immediately regenerate its vector embedding.

        The ChromaDB record is updated in-place (upsert semantics) so the chunk
        retains its original ID and all downstream references remain valid.
        Retrieval caches are invalidated to ensure the new embedding is used
        on the next query.
        """
        chunk = db_ops.get_chunk(chunk_id)
        if not chunk:
            raise ValueError(f"Chunk '{chunk_id}' not found.")

        new_content = new_content.strip()
        if not new_content:
            raise ValueError("Chunk content cannot be empty.")

        embedding = self.embedding_manager.generate_embeddings([new_content])[0]
        meta = {
            k: str(v) if not isinstance(v, (str, int, float, bool)) else v
            for k, v in {
                "source_file": chunk.get("document_filename", ""),
                "page": chunk.get("page_number", 0),
                "file_type": "pdf",
            }.items()
        }
        meta["content_length"] = len(new_content)

        self.vector_store.collection.update(
            ids=[chunk_id],
            embeddings=[embedding.tolist()],
            documents=[new_content],
            metadatas=[meta],
        )

        db_ops.update_chunk_content(
            chunk_id,
            new_content,
            len(new_content),
            estimate_tokens(new_content),
        )
        self.retrieval_pipeline.invalidate_caches([chunk_id])

        return db_ops.get_chunk(chunk_id) or {}

    def reembed_chunk(self, chunk_id: str) -> Dict[str, Any]:
        """Regenerate embedding for a single chunk."""
        chunk = db_ops.get_chunk(chunk_id)
        if not chunk:
            raise ValueError(f"Chunk '{chunk_id}' not found.")

        content = chunk.get("content", "")
        if not content.strip():
            raise ValueError("Chunk has no content to embed.")

        embedding = self.embedding_manager.generate_embeddings([content])[0]
        meta = {
            "source_file": chunk.get("document_filename", ""),
            "page": chunk.get("page_number", 0),
            "content_length": len(content),
            "file_type": "pdf",
        }

        self.vector_store.collection.update(
            ids=[chunk_id],
            embeddings=[embedding.tolist()],
            documents=[content],
            metadatas=[meta],
        )
        db_ops.update_chunk_embedding_status(chunk_id, config.EMBEDDING_MODEL)
        self.retrieval_pipeline.invalidate_caches([chunk_id])

        return {"success": True, "chunk_id": chunk_id, "embedding_model": config.EMBEDDING_MODEL}

    def reembed_chunks(self, chunk_ids: List[str]) -> Dict[str, Any]:
        """Re-embed multiple chunks."""
        results = {"success": [], "failed": []}
        for cid in chunk_ids:
            try:
                self.reembed_chunk(cid)
                results["success"].append(cid)
            except Exception as e:
                results["failed"].append({"chunk_id": cid, "error": str(e)})
        return results

    def reset_all(self) -> None:
        """Clear the entire vector store and all SQLite records."""
        self.vector_store.reset()
        self.retrieval_pipeline.invalidate_caches()
        self._session_memory.clear()
        try:
            # Clear all document records (chunks cascade)
            import sqlite3
            conn = db_ops.get_connection()
            conn.execute("DELETE FROM documents")
            conn.execute("DELETE FROM chunks")
            conn.commit()
            conn.close()
        except Exception as e:
            logger.warning(f"DB reset failed: {e}")

    def get_vector_db_count(self) -> int:
        """Return total chunk count in the vector store."""
        return self.vector_store.count()

    def rename_document(self, old_filename: str, new_filename: str) -> bool:
        """Rename a document in the filesystem and update DB."""
        import shutil
        old_path = os.path.join(config.UPLOAD_FOLDER, old_filename)
        new_path = os.path.join(config.UPLOAD_FOLDER, new_filename)

        if os.path.exists(old_path):
            shutil.move(old_path, new_path)

        try:
            db_ops.rename_document_record(old_filename, new_filename)
        except Exception as e:
            logger.warning(f"DB rename failed: {e}")
            return False

        return True

    def reembed_document(self, filename: str) -> Dict[str, Any]:
        """Re-embed a document by filename."""
        filepath = os.path.join(config.UPLOAD_FOLDER, filename)
        if not os.path.exists(filepath):
            raise FileNotFoundError(f"File not found: {filepath}")

        # Delete old embeddings
        self.delete_document(filename)

        # Re-ingest
        return self.ingest_pdf(filepath)


# ─── Singleton ────────────────────────────────────────────────────────────────

_rag_service: Optional[RAGService] = None


def get_rag_service() -> RAGService:
    """FastAPI dependency — returns the singleton RAGService instance."""
    global _rag_service
    if _rag_service is None:
        _rag_service = RAGService()
    return _rag_service


def init_rag_service() -> RAGService:
    """Called once at startup to initialize the singleton."""
    global _rag_service
    _rag_service = RAGService()
    return _rag_service

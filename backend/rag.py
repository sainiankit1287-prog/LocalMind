"""
rag.py
------
Core document ingestion and base retrieval layer.

Responsible for:
  - Loading PDF files page-by-page via PyPDFLoader
  - Splitting pages into optimized text chunks
  - Generating local sentence embeddings (all-MiniLM-L6-v2)
  - Persisting embeddings in a ChromaDB vector store
  - Simple semantic search via RAGRetriever

The higher-level RAGService (services/rag_service.py) orchestrates this
module alongside the advanced retrieval pipeline and LLM generation.
"""

import os
import uuid
import logging
import re
from pathlib import Path
from typing import List, Dict, Any

import numpy as np
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from sentence_transformers import SentenceTransformer
import chromadb
from langchain_ollama import ChatOllama
from langchain_core.messages import HumanMessage, SystemMessage

import config

logger = logging.getLogger(__name__)


def _clean_extracted_text(text: str) -> str:
    """Normalize PDF extraction artifacts without removing document structure."""
    text = text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")
    # Remove trailing whitespace while retaining bullets, headings, and table rows.
    lines = [line.rstrip() for line in text.split("\n")]
    cleaned = "\n".join(lines)
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def _section_metadata(text: str, current: Dict[str, str] | None = None) -> Dict[str, str]:
    """Find the first useful section heading in a page's extracted text."""
    metadata = dict(current or {})
    for raw_line in text.splitlines():
        line = raw_line.strip().strip("# ")
        if not line or len(line) > 140:
            continue
        numbered = re.match(r"^(\d+(?:\.\d+)*)(?:[.)])?\s+(.+)$", line)
        if numbered:
            number, heading = numbered.groups()
            metadata.update({
                "section_number": number,
                "section_heading": heading.strip().rstrip(":"),
                "section_group": number.split(".")[0],
            })
            return metadata
        if raw_line.lstrip().startswith("#"):
            metadata.update({
                "section_heading": line.rstrip(":"),
                "section_group": metadata.get("section_group", ""),
            })
            return metadata
    return metadata


def _section_blocks(document: Any) -> List[Any]:
    """Split a page into numbered/Markdown sections before character chunking."""
    text = document.page_content
    heading_pattern = re.compile(
        r"(?m)^(?=\s*(?:\d+(?:\.\d+)*(?:[.)])?\s+.+|#{1,6}\s+.+)\s*$)"
    )
    starts = [match.start() for match in heading_pattern.finditer(text)]
    if len(starts) <= 1:
        return [document]

    blocks: List[Any] = []
    boundaries = starts + [len(text)]
    preamble = text[: starts[0]].strip()
    if preamble:
        blocks.append(document.__class__(page_content=preamble, metadata=dict(document.metadata)))
    for start, end in zip(boundaries[:-1], boundaries[1:]):
        block = text[start:end].strip()
        if not block:
            continue
        metadata = dict(document.metadata)
        metadata.update(_section_metadata(block, metadata))
        blocks.append(document.__class__(page_content=block, metadata=metadata))
    return blocks or [document]


# ─── Document Loading ─────────────────────────────────────────────────────────

def load_pdf(filepath: str) -> List[Any]:
    """
    Load a single PDF file and return a list of LangChain Document objects.
    
    Each Document corresponds to one page of the PDF.
    Metadata includes source filename, page number, and file type.
    
    Args:
        filepath: Absolute path to the PDF file.
    
    Returns:
        List of Document objects with page content and metadata.
    """
    pdf_path = Path(filepath)
    logger.info(f"Loading PDF: {pdf_path.name}")

    try:
        loader = PyPDFLoader(str(pdf_path))
        documents = loader.load()

        # Enrich metadata and carry the active section across page boundaries.
        active_section: Dict[str, str] = {}
        for page_index, doc in enumerate(documents):
            doc.page_content = _clean_extracted_text(doc.page_content)
            page_section = _section_metadata(doc.page_content, active_section)
            active_section = page_section
            doc.metadata["source_file"] = pdf_path.name
            doc.metadata["file_type"] = "pdf"
            doc.metadata["document_name"] = pdf_path.name
            doc.metadata["source_location"] = f"{pdf_path.name}#page={page_index + 1}"
            doc.metadata.update(page_section)

        logger.info(f"Loaded {len(documents)} pages from {pdf_path.name}")
        return documents

    except Exception as e:
        logger.error(f"Error loading PDF {pdf_path.name}: {e}")
        raise


def split_documents(
    documents: List[Any],
    chunk_size: int = config.CHUNK_SIZE,
    chunk_overlap: int = config.CHUNK_OVERLAP,
) -> List[Any]:
    """
    Split a list of Documents into smaller chunks for better RAG performance.
    
    Uses RecursiveCharacterTextSplitter — same as the notebook implementation.
    
    Args:
        documents:     List of LangChain Document objects.
        chunk_size:    Maximum characters per chunk (default from config).
        chunk_overlap: Overlap between consecutive chunks (default from config).
    
    Returns:
        List of smaller Document chunks.
    """
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        length_function=len,
        # Prefer semantic boundaries: paragraphs > sentences > words > chars
        # This keeps table rows, list items, and sentences intact
        separators=["\n\n", "\n", ". ", "! ", "? ", "; ", " ", ""],
    )
    section_documents = [
        section_doc
        for document in documents
        for section_doc in _section_blocks(document)
    ]
    chunks = text_splitter.split_documents(section_documents)
    for chunk_index, chunk in enumerate(chunks):
        metadata = chunk.metadata
        metadata["chunk_index"] = chunk_index
        metadata["doc_index"] = chunk_index
        section = metadata.get("section_heading")
        if section and section.lower() not in chunk.page_content[: len(section) + 20].lower():
            # Put the section label into the embedding text so a query naming a
            # section can also retrieve its detailed example paragraphs.
            prefix = metadata.get("section_number", "")
            label = f"{prefix} {section}".strip()
            chunk.page_content = f"{label}\n{chunk.page_content}"
        source = metadata.get("source_file", "unknown")
        page = metadata.get("page", 0)
        metadata["source_location"] = (
            f"{source}#page={int(page) + 1 if str(page).isdigit() else page}"
            f"#chunk={chunk_index}"
        )
    logger.info(f"Split {len(documents)} pages into {len(chunks)} chunks")
    return chunks


# ─── EmbeddingManager ─────────────────────────────────────────────────────────

class EmbeddingManager:
    """
    Handles document embedding generation using SentenceTransformers.
    
    Uses the all-MiniLM-L6-v2 model — a fast, high-quality local model
    that runs entirely offline. No API key or internet required.
    
    (Taken directly from notebook/pdf_loader.ipynb)
    """

    def __init__(self, model_name: str = config.EMBEDDING_MODEL):
        """
        Initialize and load the SentenceTransformer model.
        
        Args:
            model_name: HuggingFace model name (default: all-MiniLM-L6-v2).
        """
        self.model_name = model_name
        self.model: SentenceTransformer | None = None
        self._load_model()

    def _load_model(self):
        """Load the SentenceTransformer model from local cache or download once."""
        try:
            logger.info(f"Loading embedding model: {self.model_name}")
            self.model = SentenceTransformer(self.model_name)
            logger.info(
                f"Embedding model loaded. Dimension: {self.model.get_sentence_embedding_dimension()}"
            )
        except Exception as e:
            logger.error(f"Failed to load embedding model '{self.model_name}': {e}")
            raise

    def generate_embeddings(self, texts: List[str]) -> np.ndarray:
        """
        Generate embeddings for a list of text strings.
        
        Args:
            texts: List of text strings to embed.
        
        Returns:
            NumPy array of shape (len(texts), embedding_dim).
        """
        if self.model is None:
            raise ValueError("Embedding model not loaded.")

        embeddings = self.model.encode(
            texts,
            show_progress_bar=False,
            convert_to_numpy=True,
            batch_size=32,
        )
        return embeddings


# ─── VectorStore ──────────────────────────────────────────────────────────────

class VectorStore:
    """
    Manages document embeddings in a ChromaDB persistent vector store.
    
    (Taken directly from notebook/pdf_loader.ipynb)
    """

    def __init__(
        self,
        collection_name: str = config.CHROMA_COLLECTION,
        persist_directory: str = config.CHROMA_PATH,
    ):
        """
        Initialize ChromaDB client and get/create the collection.
        
        Args:
            collection_name:   Name of the ChromaDB collection.
            persist_directory: Directory where ChromaDB saves its data.
        """
        self.collection_name = collection_name
        self.persist_directory = persist_directory
        self.client: chromadb.PersistentClient | None = None
        self.collection = None
        self._initialize_store()

    def _initialize_store(self):
        """Initialize the ChromaDB client and collection."""
        try:
            os.makedirs(self.persist_directory, exist_ok=True)
            self.client = chromadb.PersistentClient(path=self.persist_directory)
            self.collection = self.client.get_or_create_collection(
                name=self.collection_name,
                metadata={"description": "PDF document embeddings for RAG"},
            )
            logger.info(
                f"VectorStore ready. Collection: {self.collection_name}, "
                f"Documents: {self.collection.count()}"
            )
        except Exception as e:
            logger.error(f"Failed to initialize VectorStore: {e}")
            raise

    def add_documents(self, documents: List[Any], embeddings: np.ndarray):
        """
        Add documents and their pre-computed embeddings to ChromaDB.
        
        Args:
            documents:  List of LangChain Document objects.
            embeddings: Numpy array of embeddings (one per document).
        """
        if len(documents) != len(embeddings):
            raise ValueError("Documents and embeddings count must match.")

        ids, metadatas, texts, embedding_list = [], [], [], []

        for i, (doc, embedding) in enumerate(zip(documents, embeddings)):
            doc_id = f"doc_{uuid.uuid4().hex[:8]}_{i}"
            ids.append(doc_id)

            # Sanitize metadata values: ChromaDB requires scalar types (str, int, float, bool).
            # Any other type (e.g. list, NoneType) is coerced to a string to prevent
            # a ChromaDB InvalidMetadataValueError at insertion time.
            meta = {k: str(v) if not isinstance(v, (str, int, float, bool)) else v
                    for k, v in doc.metadata.items()}
            meta["doc_index"] = i
            meta["content_length"] = len(doc.page_content)
            metadatas.append(meta)

            texts.append(doc.page_content)
            embedding_list.append(embedding.tolist())

        self.collection.add(
            ids=ids,
            embeddings=embedding_list,
            metadatas=metadatas,
            documents=texts,
        )
        logger.info(f"Added {len(documents)} chunks. Total: {self.collection.count()}")

    def count(self) -> int:
        """Return the total number of chunks stored."""
        return self.collection.count() if self.collection else 0

    def reset(self):
        """Delete and recreate the collection (clears all data)."""
        if self.client:
            self.client.delete_collection(self.collection_name)
            self.collection = self.client.get_or_create_collection(
                name=self.collection_name,
                metadata={"description": "PDF document embeddings for RAG"},
            )
            logger.info(f"Collection '{self.collection_name}' reset.")

    def delete_by_source(self, source_file: str) -> int:
        """
        Delete all chunks that came from a specific PDF file.
        
        Args:
            source_file: Filename (e.g., 'myfile.pdf') to remove.
        
        Returns:
            Number of chunks deleted.
        """
        if not self.collection:
            return 0
        results = self.collection.get(
            where={"source_file": source_file},
            include=["documents"],
        )
        ids_to_delete = results.get("ids", [])
        if ids_to_delete:
            self.collection.delete(ids=ids_to_delete)
            logger.info(f"Deleted {len(ids_to_delete)} chunks for '{source_file}'")
        return len(ids_to_delete)

    def get_unique_sources(self) -> List[Dict[str, Any]]:
        """
        Return a list of unique source files with their chunk counts.
        
        Returns:
            List of dicts: [{"filename": str, "chunks": int, "source": str}, ...]
        """
        if not self.collection or self.collection.count() == 0:
            return []

        results = self.collection.get(include=["metadatas"])
        metadatas = results.get("metadatas", [])

        source_counts: Dict[str, int] = {}
        source_paths: Dict[str, str] = {}

        for meta in metadatas:
            filename = meta.get("source_file", "unknown")
            source = meta.get("source", "")
            source_counts[filename] = source_counts.get(filename, 0) + 1
            if filename not in source_paths:
                source_paths[filename] = source

        return [
            {"filename": fn, "chunks": count, "source": source_paths.get(fn, "")}
            for fn, count in source_counts.items()
        ]


# ─── RAGRetriever ─────────────────────────────────────────────────────────────

class RAGRetriever:
    """
    Handles semantic similarity search against the vector store.
    
    (Taken directly from notebook/pdf_loader.ipynb)
    """

    def __init__(self, vector_store: VectorStore, embedding_manager: EmbeddingManager):
        """
        Initialize the retriever.
        
        Args:
            vector_store:      The ChromaDB vector store.
            embedding_manager: Used to embed the user's query.
        """
        self.vector_store = vector_store
        self.embedding_manager = embedding_manager

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
        score_threshold: float = 0.0,
    ) -> List[Dict[str, Any]]:
        """
        Retrieve the most relevant document chunks for a query.
        
        Args:
            query:           The user's question.
            top_k:           Number of results to return.
            score_threshold: Minimum cosine similarity (0.0 = no filter).
        
        Returns:
            List of dicts with keys: id, content, metadata, similarity_score, distance, rank.
        """
        logger.info(f"Retrieving top-{top_k} chunks for query: '{query[:60]}...'")

        try:
            query_embedding = self.embedding_manager.generate_embeddings([query])[0]

            results = self.vector_store.collection.query(
                query_embeddings=[query_embedding.tolist()],
                n_results=top_k,
            )

            retrieved_docs = []
            if results["documents"] and results["documents"][0]:
                for i, (doc_id, document, metadata, distance) in enumerate(
                    zip(
                        results["ids"][0],
                        results["documents"][0],
                        results["metadatas"][0],
                        results["distances"][0],
                    )
                ):
                    similarity_score = 1 - distance
                    if similarity_score >= score_threshold:
                        retrieved_docs.append(
                            {
                                "id": doc_id,
                                "content": document,
                                "metadata": metadata,
                                "similarity_score": similarity_score,
                                "distance": distance,
                                "rank": i + 1,
                            }
                        )

            logger.info(f"Retrieved {len(retrieved_docs)} relevant chunks")
            return retrieved_docs

        except Exception as e:
            logger.error(f"Retrieval error: {e}")
            return []


# ─── Answer Generation ────────────────────────────────────────────────────────
# NOTE: ask_question() is the original notebook-style generation function used
# by the legacy RAGRetriever path. The primary generation path for streaming
# and session-aware responses is RAGService.stream_answer() in rag_service.py.

def ask_question(
    query: str,
    retrieved_docs: List[Dict[str, Any]],
    model: str = config.OLLAMA_MODEL,
) -> str:
    """
    Generate an answer using Ollama given the user's question and retrieved context.
    
    This function:
      1. Builds a context string from retrieved document chunks
      2. Creates a system + user prompt
      3. Calls the local Ollama model
      4. Returns the model's response
    
    Args:
        query:         The user's question.
        retrieved_docs: Chunks returned by RAGRetriever.retrieve().
        model:         Ollama model name (e.g., 'gemma:2b', 'llama3.2').
    
    Returns:
        The model's answer as a plain string.
    """
    if not retrieved_docs:
        system_prompt = "You are a helpful AI assistant."
        user_prompt = query
    else:
        # Build context from retrieved chunks
        context_parts = []
        for i, doc in enumerate(retrieved_docs, 1):
            source = doc["metadata"].get("source_file", "unknown")
            page = doc["metadata"].get("page", "?")
            context_parts.append(
                f"[Source {i}: {source}, Page {page}]\n{doc['content']}"
            )
        context = "\n\n---\n\n".join(context_parts)

        # System prompt — instructs the model to answer from context only
        system_prompt = """You are a helpful AI assistant that answers questions based on the provided document context.

Rules:
- Answer ONLY based on the provided context.
- If the context doesn't contain enough information, say so honestly.
- Be concise but thorough.
- Use markdown formatting when helpful (e.g., lists, code blocks).
- Always cite the source documents when referencing specific information.
- Do NOT make up information not present in the context."""

        user_prompt = f"""Context from uploaded documents:

{context}

---

Question: {query}

Please provide a helpful answer based on the context above."""

    try:
        llm = ChatOllama(
            model=model,
            temperature=0.1,
            base_url=config.OLLAMA_BASE_URL,
            num_ctx=config.OLLAMA_NUM_CTX,
            num_predict=config.MAX_TOKENS,
            top_p=config.TOP_P,
            repeat_penalty=config.REPEAT_PENALTY,
            repeat_last_n=config.REPEAT_LAST_N,
        )
        messages = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]
        response = llm.invoke(messages)
        return response.content

    except Exception as e:
        logger.error(f"Ollama error: {e}")
        # Provide actionable error messages for the two most common failure modes
        # so that end users can self-resolve without reading logs.
        if "connection refused" in str(e).lower() or "connect" in str(e).lower():
            raise ConnectionError(
                f"Cannot connect to Ollama at {config.OLLAMA_BASE_URL}. "
                "Please run 'ollama serve' in your terminal."
            )
        if "model" in str(e).lower() and "not found" in str(e).lower():
            raise ValueError(
                f"Model '{model}' not found. Run 'ollama pull {model}' to download it."
            )
        raise

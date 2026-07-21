# LocalMind — Local RAG AI Assistant

> **Chat with your documents. Powered by local LLMs. Zero cloud. Complete privacy.**

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Python 3.13+](https://img.shields.io/badge/python-3.13+-blue.svg)](https://python.org)
[![Node.js 18+](https://img.shields.io/badge/node-18+-green.svg)](https://nodejs.org)
[![Powered by Ollama](https://img.shields.io/badge/powered%20by-Ollama-orange.svg)](https://ollama.com)

---

## Project Overview

**LocalMind** is a fully local, privacy-first Retrieval-Augmented Generation (RAG) system that lets you have intelligent conversations with your PDF documents — entirely on your own machine.

Most AI assistants require sending your documents to remote cloud servers. LocalMind is built on the opposite principle: every component — from the language model to the vector database — runs on your hardware. Your data never leaves your computer.

**Why RAG?** Large language models have a knowledge cutoff and no awareness of your private documents. RAG bridges this gap by searching your documents for relevant information first, then feeding that context to the LLM to generate an accurate, grounded answer — rather than hallucinating one.

LocalMind supports two modes:
- **RAG Mode** — answers are grounded in your uploaded documents with source citations.
- **Normal Mode** — a general-purpose AI conversation without document retrieval.

---

## Features

- **PDF Upload & Indexing** — Upload one or more PDFs; documents are chunked and embedded automatically.
- **Semantic Document Search** — Retrieve the most relevant sections using dense vector search via ChromaDB.
- **Hybrid Retrieval** — Combines semantic vector search with BM25 keyword search for higher retrieval accuracy.
- **Neural Reranking** — A cross-encoder model rescores candidates before passing context to the LLM.
- **Local LLM Generation** — Generates answers using any Ollama-compatible model (Gemma, LLaMA, Mistral, Qwen, etc.).
- **Source Attribution** — Every RAG answer includes references to the source document and page number.
- **Normal Chat Mode** — Use the assistant as a general AI chatbot when no document context is needed.
- **Chat Session History** — Conversations are persisted locally and maintain multi-turn context.
- **Document Management** — View, browse, and delete uploaded documents from the UI.
- **Chunk Browser** — Inspect the indexed text chunks for any document.
- **Responsive UI** — Clean React interface with streaming responses and markdown rendering.
- **Fully Offline** — After dependencies are installed, no internet connection is required.

---

## How It Works

### Ingestion Pipeline (Upload Time)

1. User uploads a PDF document through the UI.
2. The backend extracts text from each page using PyPDF.
3. Extracted text is cleaned without removing headings, bullets, tables, or paragraph relationships. Numbered and Markdown headings are carried across page boundaries.
4. Text is split into 1,200-character chunks with 240-character overlap, preferring paragraph, line, sentence, and word boundaries. Each chunk retains document, page, section, chunk, and source-location metadata.
5. Each chunk is converted into a 384-dimensional embedding vector using `all-MiniLM-L6-v2` running locally.
6. Embeddings and chunk metadata are stored in **ChromaDB** (vector store) and **SQLite** (metadata).

### Retrieval & Generation Pipeline (Query Time)

1. User submits a question in the chat interface.
2. The system performs **hybrid retrieval** — combining dense vector search and BM25 keyword search over up to 50 candidates.
3. When numbered sections are present, sibling chunks in the same section group are added. This prevents an introductory subsection from hiding its related practical example.
4. A **cross-encoder reranker** rescores candidates; related sections are not discarded solely because their raw score is lower.
5. The top 10 complete chunks are assembled in document order. Chunks are never silently cut in half; omitted chunks are logged with their IDs if the context budget is exceeded.
6. The prompt is sent to the local **Ollama LLM**, which generates a grounded answer.
7. The answer is streamed back token-by-token to the frontend with source, page, section, and chunk citations.
8. For non-document questions, the assistant responds directly as a general AI chatbot.

### Workflow Diagram

```mermaid
flowchart TD
    A([User Uploads PDF]) --> B[Extract Text per Page]
    B --> C[Split into Chunks]
    C --> D[Generate Embeddings\nall-MiniLM-L6-v2]
    D --> E[(ChromaDB\nVector Store)]
    D --> F[(SQLite\nMetadata DB)]

    G([User Asks a Question]) --> H{RAG Mode?}

    H -- Yes --> I[Hybrid Retrieval\nVector Search + BM25]
    I --> J[Cross-Encoder Reranking]
    J --> K[Assemble Context Window]
    K --> L[Local Ollama LLM]
    L --> M([Streamed Answer + Sources])

    H -- No --> N[Direct LLM Prompt]
    N --> L
```

---

## Tech Stack

| Category | Technology |
|---|---|
| **Frontend** | React, Vite, Framer Motion, Lucide Icons |
| **Backend** | FastAPI, Python 3.13, Uvicorn |
| **AI Model** | Ollama (Gemma, LLaMA, Mistral, Qwen — local) |
| **Embeddings** | SentenceTransformers `all-MiniLM-L6-v2` (local) |
| **Vector Database** | ChromaDB |
| **Metadata Database** | SQLite |
| **Retrieval Framework** | LangChain, BM25 (`rank-bm25`) |
| **Reranker** | `cross-encoder/ms-marco-MiniLM-L-6-v2` |
| **Document Processing** | PyPDF, PyMuPDF |

---

## System Requirements

| Component | Minimum | Recommended |
|---|---|---|
| OS | Windows 10, Linux, macOS | Windows 11 / Ubuntu 22+ / macOS 13+ |
| RAM | 8 GB | 16 GB |
| CPU | Intel / AMD x64 | Modern multi-core |
| GPU | Not required | Optional — speeds up LLM inference |
| Python | 3.13+ | 3.13 |
| Node.js | 18+ | 20+ |
| Disk | 5 GB free | 20 GB (for multiple LLM models) |

---

## Installation

### 1. Clone the Repository

```bash
git clone https://github.com/sainiankit1287-prog/LocalMind.git
cd LocalMind
```

### 2. Install Ollama and Download a Model

Download Ollama from [https://ollama.com](https://ollama.com), then pull a model:

```bash
# Lightweight — recommended for 8 GB RAM
ollama pull gemma:2b

# More capable — requires 16 GB RAM
ollama pull llama3.2

# Balanced quality and speed
ollama pull qwen2.5
```

### 3. Set Up the Python Backend

```bash
# From the project root (ragsystem/)
python -m venv .venv

# Activate — Windows PowerShell
.venv\Scripts\Activate.ps1

# Activate — Linux / macOS
source .venv/bin/activate

# Install dependencies
pip install -r backend/requirements.txt
```

> **Note:** `torch` is a large package (~2 GB). First install may take 5–10 minutes.

### 4. Configure the Backend

```bash
# Copy the example environment file
copy backend\.env.example backend\.env   # Windows
cp backend/.env.example backend/.env     # Linux / macOS
```

Open `backend/.env` and set your model name if different from the default:

```env
OLLAMA_MODEL=gemma:2b
```

### 5. Set Up the Frontend

```bash
cd frontend
npm install

# Copy environment file
copy .env.example .env   # Windows
cp .env.example .env     # Linux / macOS
```

---

## Usage

### Starting the Application

Run each of the following in a **separate terminal**:

**Terminal 1 — Ollama:**
```bash
ollama serve
```

**Terminal 2 — Backend** (from project root, with `.venv` active):
```bash
python backend/app.py
```

**Terminal 3 — Frontend:**
```bash
cd frontend
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** in your browser.

> **Windows PowerShell note:** If `npm run dev` is blocked by execution policy, use:
> `node_modules\.bin\vite.cmd` instead, or run
> `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` once.

### Using the Application

1. **Upload a PDF** — Click the upload button on the Chat page or visit the Documents page.
2. **Wait for indexing** — A confirmation message appears when the document is ready.
3. **Select RAG mode** — Use the mode selector to choose **RAG**, **Normal**, or **Auto**.
4. **Ask a question** — Type your question and press Enter. In RAG mode, the assistant searches your documents first.
5. **View sources** — Click the sources panel below any RAG answer to see which pages were referenced.
6. **Switch modes** — Switch to Normal mode for general AI conversations unrelated to your documents.

---

## Project Structure

```
LocalMind/
├── backend/            # FastAPI backend
│   ├── app.py          # Application entry point
│   ├── config.py       # Configuration and environment variables
│   ├── rag.py          # Document ingestion and embedding logic
│   ├── database.py     # SQLite persistence layer
│   ├── models/         # Pydantic schemas
│   ├── routes/         # API route handlers
│   ├── services/       # Business logic (RAG service, retrieval pipeline)
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/           # React + Vite frontend
│   ├── src/
│   │   ├── pages/      # Chat, Documents, Chunks, Settings, Analytics
│   │   ├── components/ # Reusable UI components
│   │   ├── hooks/      # Custom React hooks
│   │   ├── services/   # API client
│   │   └── context/    # Global state
│   └── .env.example
│
├── data/
│   └── vector_store/   # ChromaDB storage (auto-created at runtime)
│
└── notebook/           # Jupyter notebooks (development reference)
```

---

## Configuration

### Backend (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `OLLAMA_MODEL` | `gemma:2b` | Local LLM model name |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL |
| `OLLAMA_NUM_CTX` | `8192` | Model context window size |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Local embedding model |
| `CHUNK_SIZE` | `1200` | Text chunk size in characters |
| `CHUNK_OVERLAP` | `240` | Overlap between consecutive chunks |
| `RETRIEVAL_FINAL_K` | `10` | Complete chunks passed to the LLM |
| `RETRIEVAL_CANDIDATE_K` | `50` | Hybrid candidates considered before reranking |
| `MAX_CONTEXT_CHARS` | `24000` | Maximum complete-context budget |
| `DEBUG_RAG` | `false` | Log rewritten queries, chunk metadata, and final context |
| `TEMPERATURE` | `0.1` | LLM sampling temperature |
| `MAX_TOKENS` | `3072` | Maximum generated tokens |
| `HOST` | `0.0.0.0` | Backend bind host |
| `PORT` | `8000` | Backend port |
| `CORS_ORIGINS` | `http://localhost:5173` | Allowed frontend origin(s) |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | FastAPI backend URL |

---

## API Documentation

Interactive API documentation is available when the backend is running:

- **Swagger UI:** http://localhost:8000/docs
- **ReDoc:** http://localhost:8000/redoc

## RAG completeness and troubleshooting

The previous pipeline could retrieve the definition of a topic while missing a related example: chunks had no section identity, only the highest-scoring candidates survived reranking, and context assembly could partially truncate the last chunk. The current pipeline addresses those information-loss points before changing answer wording.

After changing chunk settings or section metadata, delete and re-upload existing documents so their ChromaDB records are rebuilt. Existing vectors do not automatically gain the new metadata.

For development diagnostics, set `DEBUG_RAG=true` in `backend/.env`. Logs include the original and rewritten query, retrieved chunk IDs and scores, source/page/section metadata, and the exact context sent to Ollama. The `/chat` response and streaming `sources` event also expose source location, section heading, and chunk IDs.

For a completeness check, upload a document containing multiple numbered subsections, ask a broad question such as `Explain Stream Processing Frameworks`, and confirm the logs/sources contain both the explanatory subsection and its related implementation/example subsection before evaluating the generated answer.

---

## Privacy

LocalMind is built privacy-first:

- **No cloud dependencies** — the LLM, embeddings, and vector database all run locally on your hardware.
- **No accounts or tracking** — there is no login, telemetry, analytics calls, or personal data collection.
- **No external API calls** — after installation, the application operates entirely offline.
- **Documents stay local** — uploaded PDFs are stored only on your own disk under `backend/uploads/`.
- **Suitable for sensitive environments** — designed for use cases where documents cannot leave a controlled system (legal, medical, finance, research, government).

---

## Troubleshooting

**Ollama not running:**
```bash
ollama serve
```

**Model not found:**
```bash
ollama pull gemma:2b
```

**Port 8000 already in use (Windows):**
```bash
netstat -ano | findstr :8000
taskkill /PID <PID> /F
```

**PowerShell script execution blocked:**
```bash
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

**First response is slow:** The embedding model (~90 MB) downloads automatically on first use. The LLM also loads into RAM on first inference. Subsequent queries are significantly faster.

---

## Roadmap

Planned improvements for future releases:

- **DOCX and TXT support** — ingest Word documents and plain text files
- **OCR support** — process scanned PDFs using Tesseract
- **Docker deployment** — single-command setup with Docker Compose
- **Multi-user support** — role-based access for team deployments
- **GPU acceleration guidance** — documented setup for CUDA/Metal

---

## Contributing

Contributions are welcome. Please follow this workflow:

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Make your changes with clear, focused commits.
4. Open a Pull Request with a description of what was changed and why.

Please keep components modular, avoid breaking existing functionality, and match the existing code style.

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

## Acknowledgements

- [Ollama](https://ollama.com) — local LLM serving
- [LangChain](https://www.langchain.com) — RAG orchestration framework
- [ChromaDB](https://www.trychroma.com) — local vector database
- [SentenceTransformers](https://sbert.net) — local embedding models
- [FastAPI](https://fastapi.tiangolo.com) — Python web framework
- [React](https://react.dev) + [Vite](https://vitejs.dev) — frontend tooling
- [Framer Motion](https://www.framer.com/motion) — UI animations

---

*Your documents belong to you.*

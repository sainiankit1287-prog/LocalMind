# 🛡️ PrivatePDF — Local AI PDF Assistant

> **Chat with your confidential documents. 100% local. Zero cloud. Complete privacy.**

[![License: MIT](https://img.shields.io/badge/License-MIT-purple.svg)](LICENSE)
[![Python 3.13+](https://img.shields.io/badge/python-3.13+-blue.svg)](https://python.org)
[![Node 20+](https://img.shields.io/badge/node-20+-green.svg)](https://nodejs.org)
[![Ollama](https://img.shields.io/badge/powered%20by-Ollama-orange.svg)](https://ollama.com)

---

## Overview

PrivatePDF is a **privacy-first local AI assistant** that lets you upload PDF documents, manage sessions and chunks, and have a conversation with them using a **locally running Ollama language model**.

Everything runs on your own machine:

- ✅ Documents never leave your computer
- ✅ AI model runs locally via Ollama
- ✅ Embeddings created locally (SentenceTransformers)
- ✅ Vectors stored locally (ChromaDB)
- ✅ Conversation sessions and streaming chat
- ✅ Document preview, rename, re-embed, and chunk management
- ✅ Local analytics and model discovery
- ✅ No OpenAI, no Gemini, no Anthropic
- ✅ No internet required after installation
- ✅ No user accounts, no login, no tracking
- ✅ No external analytics or telemetry

**Ideal for:** hospitals, law firms, HR departments, banks, government offices, schools, researchers, and anyone who handles confidential documents.

---

## Screenshots

> _Upload your PDF and start the app to see the live interface._

| Landing Page | Chat Interface | Settings |
|---|---|---|
| `screenshot-landing.png` | `screenshot-chat.png` | `screenshot-settings.png` |

---

## Features

### 🔒 Privacy & Security
- All document processing happens on your machine
- No cloud APIs, no third-party services
- No user accounts or registration required
- Suitable for HIPAA, GDPR, and internal secrecy requirements

### 🤖 AI Chat
- ChatGPT-style interface with message history
- Streaming chat responses with session support
- Normal chat mode for direct LLM conversations
- Source attribution — see exactly which page the answer came from
- Markdown rendering with syntax highlighting
- Copy-to-clipboard on each answer

### 📄 PDF Management
- Single and multiple PDF upload
- Drag-and-drop support
- Progress bar during embedding
- Document preview in the browser
- Rename, re-embed, or delete individual documents
- Delete individual documents or reset all

### 🧩 Content Operations
- Browse, filter, edit, re-embed, and delete individual chunks
- View indexed documents and full metadata
- Inspect local analytics for documents, sessions, messages, and storage
- Discover installed Ollama models from the UI

### ⚙️ Configurable
- Choose your Ollama model (Gemma, LLaMA, Mistral, Qwen, etc.)
- Adjust chunk size and retrieval count
- Configurable via environment variables

---

## Privacy Statement

> **None of your documents are ever uploaded to a cloud server.**

PrivatePDF uses:
- **Ollama** — runs AI models locally on your CPU/GPU
- **SentenceTransformers** (`all-MiniLM-L6-v2`) — creates embeddings locally
- **ChromaDB** — stores vectors on your local disk
- **FastAPI** — local HTTP server, no external connections
- **React + Vite** — frontend runs in your browser, communicates only with localhost

---

## System Requirements

| Component | Minimum | Recommended |
|---|---|---|
| OS | Windows 10, Linux, macOS | Windows 11 / Ubuntu 22+ / macOS 13+ |
| RAM | 8 GB | 16 GB |
| CPU | Intel/AMD x64 | Modern multi-core |
| GPU | Not required | Optional (speeds up LLM) |
| Python | 3.13+ | 3.13 |
| Node.js | 18+ | 20+ |
| Disk | 5 GB free | 20 GB (for multiple models) |

---

## Installation Guide

### Step 1: Clone the Repository

```bash
git clone https://github.com/yourusername/privatepdf.git
cd privatepdf
```

### Step 2: Install Ollama

**Windows / macOS:**
Download the installer from [https://ollama.com](https://ollama.com)

**Linux:**
```bash
curl -fsSL https://ollama.com/install.sh | sh
```

### Step 3: Download an AI Model

```bash
# Recommended — fast and good quality
ollama pull gemma:2b

# Or other options
ollama pull llama3.2
ollama pull qwen2.5
ollama pull mistral

# Verify your download
ollama list
```

### Step 4: Set Up the Python Backend

```bash
# Create a virtual environment (or use the existing .venv)
python -m venv .venv

# Activate it
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

# Install backend dependencies
cd backend
pip install -r requirements.txt
cd ..
```

### Step 5: Configure Environment Variables

```bash
# Create backend/.env if you want to override defaults
# OLLAMA_MODEL=gemma:2b
# OLLAMA_BASE_URL=http://localhost:11434
# CHUNK_SIZE=800
# RETRIEVAL_TOP_K=10
```

### Step 6: Set Up the Frontend

```bash
cd frontend
npm install

# Create frontend/.env if you want to override the backend URL
# VITE_API_URL=http://localhost:8000
```

---

## Running the Application

### 1. Start Ollama

```bash
# In a terminal
ollama serve
```

### 2. Start the Backend

```bash
# In one terminal from the project root, with .venv activated
cd backend
python app.py

# Or with uvicorn directly
uvicorn app:app --reload --port 8000
```

You should see:
```
INFO: RAG AI Assistant — Backend Starting
INFO: Ollama model  : gemma:2b
INFO: Embed model   : all-MiniLM-L6-v2
INFO: ChromaDB path : ../data/vector_store
INFO: Upload folder : ./uploads
INFO: Database      : ./ragsystem.db
INFO: RAG Service initialized successfully
INFO: Application startup complete.
Uvicorn running on http://0.0.0.0:8000
```

### 3. Start the Frontend

```bash
# In another terminal from the project root
cd frontend
npm run dev
```

Visit **http://localhost:5173** in your browser.

---

## How RAG Works

```
📄 Upload PDF
     ↓
📝 Extract Text (PyPDFLoader — page by page)
     ↓
✂️  Split into Chunks (800 chars, 150 overlap)
     ↓
🧮 Generate Embeddings (all-MiniLM-L6-v2 — local model)
     ↓
💾 Store in ChromaDB (persistent local vector database)
     ↓
🗄️  Store Metadata in SQLite (documents, chunks, sessions)
     ↓
❓ User Asks a Question
     ↓
🧠 Include Session History (if available)
     ↓
🔍 Hybrid Retrieval + Re-ranking (vector + BM25)
     ↓
📑 Retrieve Top-K Relevant Chunks (final context window)
     ↓
🤖 Send Context + Question to Ollama (local LLM)
     ↓
💬 Generate Answer (grounded in your documents)
     ↓
✨ Return Answer + Source Citations
```

---

## Project Structure

```
ragsystem/
├── backend/                    ← FastAPI backend
│   ├── app.py                  ← Application entry point
│   ├── config.py               ← All configuration settings
│   ├── database.py             ← SQLite persistence layer
│   ├── rag.py                  ← Core RAG logic (from notebooks)
│   ├── models/
│   │   └── schemas.py          ← Pydantic request/response models
│   ├── routes/
│   │   ├── health.py           ← GET /health
│   │   ├── upload.py           ← POST /upload
│   │   ├── chat.py             ← POST /chat
│   │   ├── documents.py        ← Document preview, rename, re-embed, reset
│   │   ├── sessions.py         ← Chat session management
│   │   ├── chunks.py           ← Chunk browsing and editing
│   │   ├── models.py           ← GET /models
│   │   └── analytics.py        ← GET /analytics
│   ├── services/
│   │   ├── rag_service.py      ← Business logic singleton
│   │   ├── retrieval_pipeline.py ← Hybrid retrieval and re-ranking
│   │   └── document_service.py ← File system operations
│   ├── uploads/                ← Uploaded PDFs (created at runtime)
│   ├── requirements.txt
│   └── .env                    ← Optional local overrides
│
├── frontend/                   ← React + Vite + Tailwind CSS
│   ├── src/
│   │   ├── pages/
│   │   │   ├── LandingPage.jsx ← Hero, features, privacy sections
│   │   │   ├── ChatPage.jsx    ← Streaming chat with sessions and modes
│   │   │   ├── DocumentsPage.jsx ← Document management dashboard
│   │   │   ├── ChunksPage.jsx  ← Chunk browser/editor
│   │   │   ├── AnalyticsPage.jsx ← Usage and storage metrics
│   │   │   ├── SettingsPage.jsx← Model, RAG, and database settings
│   │   │   └── DocsPage.jsx    ← Inline documentation
│   │   ├── components/
│   │   │   ├── Navbar.jsx      ← Navigation bar
│   │   │   ├── Sidebar.jsx     ← Chat sidebar
│   │   │   ├── ChatMessage.jsx ← User/AI message renderer
│   │   │   ├── UploadArea.jsx  ← Drag-and-drop uploader
│   │   │   ├── TypingIndicator.jsx
│   │   │   └── StatusBadge.jsx
│   │   ├── hooks/
│   │   │   ├── useChat.js
│   │   │   ├── useUpload.js
│   │   │   └── useHealth.js
│   │   ├── services/
│   │   │   └── api.js          ← Axios API calls
│   │   └── context/
│   │       └── AppContext.jsx  ← Theme, model, global state
│   └── .env                    ← Optional local overrides
│
├── data/
│   ├── text_files/             ← Sample text files
│   └── vector_store/           ← ChromaDB storage (auto-created)
│
└── notebook/                   ← Original Jupyter notebooks
    ├── document.ipynb          ← Document loading experiments
    └── pdf_loader.ipynb        ← Full RAG pipeline notebook
```

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `OLLAMA_MODEL` | `gemma:2b` | Ollama model for answer generation |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL |
| `OLLAMA_NUM_CTX` | `8192` | Ollama context window size |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Local embedding model |
| `CHROMA_COLLECTION` | `pdf_documents` | ChromaDB collection name |
| `CHROMA_PATH` | `../data/vector_store` | ChromaDB storage path |
| `DB_PATH` | `./ragsystem.db` | SQLite database file path |
| `UPLOAD_FOLDER` | `./uploads` | Where uploaded PDFs are saved |
| `RETRIEVAL_TOP_K` | `10` | Document chunks retrieved per query |
| `RETRIEVAL_FINAL_K` | `8` | Final number of chunks passed to the LLM |
| `RETRIEVAL_CANDIDATE_K` | `40` | Candidate chunks before re-ranking |
| `CHUNK_SIZE` | `800` | Text chunk size in characters |
| `CHUNK_OVERLAP` | `150` | Overlap between consecutive chunks |
| `SIMILARITY_THRESHOLD` | `0.20` | Minimum similarity after re-ranking |
| `DUPLICATE_JACCARD_THRESHOLD` | `0.85` | Duplicate chunk filter threshold |
| `HYBRID_VECTOR_WEIGHT` | `0.7` | Weight for vector search vs BM25 |
| `MMR_LAMBDA` | `0.7` | Relevance vs diversity balance |
| `MAX_CONTEXT_CHARS` | `16000` | Maximum prompt context budget |
| `ENABLE_HYBRID` | `true` | Enable hybrid retrieval |
| `ENABLE_RERANK` | `true` | Enable cross-encoder re-ranking |
| `RERANK_MODEL` | `cross-encoder/ms-marco-MiniLM-L-6-v2` | Re-ranking model |
| `RETRIEVAL_CACHE_TTL` | `300` | Retrieval cache TTL in seconds |
| `BM25_CACHE_TTL` | `600` | BM25 cache TTL in seconds |
| `TEMPERATURE` | `0.1` | LLM sampling temperature |
| `TOP_P` | `0.9` | Nucleus sampling value |
| `MAX_TOKENS` | `2048` | Max generated tokens |
| `REPEAT_PENALTY` | `1.3` | Penalize repeated tokens |
| `REPEAT_LAST_N` | `64` | Repetition window size |
| `CONTEXT_WINDOW_MESSAGES` | `8` | Recent chat messages kept in context |
| `HOST` | `0.0.0.0` | Backend bind host |
| `PORT` | `8000` | Backend port |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Frontend URL(s) for CORS |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:8000` | FastAPI backend URL |

---

## API Documentation

The full interactive API documentation is available at:
- **Swagger UI:** http://localhost:8000/docs
- **ReDoc:** http://localhost:8000/redoc

### Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | System health check |
| `POST` | `/upload` | Upload and index a PDF |
| `POST` | `/chat` | Ask a RAG question |
| `POST` | `/chat/stream` | Streaming chat with sessions |
| `POST` | `/chat/normal` | Direct LLM chat without retrieval |
| `GET` | `/documents` | List indexed documents |
| `GET` | `/documents/detail` | Full document metadata |
| `GET` | `/documents/{filename}/detail` | Single document metadata |
| `GET` | `/documents/{filename}/preview` | Inline PDF preview |
| `POST` | `/documents/{filename}/reembed` | Re-embed a document |
| `PATCH` | `/documents/{filename}/rename` | Rename a document |
| `DELETE` | `/document/{filename}` | Delete a specific document |
| `DELETE` | `/reset` | Clear all documents |
| `GET` | `/sessions` | List chat sessions |
| `POST` | `/sessions` | Create a chat session |
| `GET` | `/sessions/{id}` | Get a session with messages |
| `PATCH` | `/sessions/{id}` | Update session metadata |
| `DELETE` | `/sessions/{id}` | Delete a session |
| `GET` | `/chunks` | Browse indexed chunks |
| `GET` | `/chunks/{id}` | Get chunk details |
| `PUT` | `/chunks/{id}` | Edit and re-embed a chunk |
| `DELETE` | `/chunks/{id}` | Delete a chunk |
| `POST` | `/chunks/{id}/reembed` | Re-embed a single chunk |
| `POST` | `/chunks/reembed` | Re-embed multiple chunks |
| `GET` | `/models` | List installed Ollama models |
| `GET` | `/analytics` | Local usage analytics |

---

## Troubleshooting

### "Ollama not running" error
```bash
ollama serve  # Start Ollama in a terminal
```

### "Model not found" error
```bash
ollama pull gemma:2b  # Download the model first
```

### Empty or irrelevant answers
- Ensure you've uploaded a PDF first
- Try asking questions more closely related to the document content
- Try increasing `RETRIEVAL_TOP_K` in `.env`

### Port already in use
```bash
# Windows: Find the process
netstat -ano | findstr :8000
# Kill it
taskkill /PID <PID> /F
```

### CORS errors in browser
- Make sure `CORS_ORIGINS` in `backend/.env` matches your frontend URL
- Default: `http://localhost:5173,http://localhost:3000`

### PDF upload takes very long
- This is normal for large PDFs — embedding takes 1–5 seconds per page
- A 200-page PDF may take 2–10 minutes on first upload

### Empty or low-quality retrieval results
- Increase `RETRIEVAL_TOP_K` or `RETRIEVAL_FINAL_K`
- Try a smaller `CHUNK_SIZE` if the document is dense
- Make sure the document has been fully indexed before asking follow-up questions

### Permission denied errors
- Run the terminal as Administrator (Windows)
- Check file permissions on `uploads/` and `data/vector_store/`

---

## FAQ

**Q: Can I use this completely offline?**  
A: Yes! After installation, no internet is required. Everything runs locally.

**Q: Is my data ever uploaded anywhere?**  
A: No. All processing happens on your machine. Nothing is sent to any external server.

**Q: Can hospitals/law firms/banks use this?**  
A: Yes, this is designed for organizations with strict data privacy requirements.

**Q: Can I upload multiple PDFs?**  
A: Yes. Upload multiple PDFs and they're all searchable together.

**Q: Can I edit or re-embed a chunk without re-uploading the whole PDF?**  
A: Yes. Use the Chunks page to edit, re-embed, or delete individual chunks.

**Q: Can I see usage stats?**  
A: Yes. The Analytics page shows documents, chunks, sessions, messages, and storage totals locally.

**Q: Can I change the AI model?**  
A: Yes. Change `OLLAMA_MODEL` in `backend/.env` or use the Settings page in the UI.

**Q: Can I use a GPU?**  
A: Yes. Ollama automatically uses your GPU if available, which dramatically speeds up inference.

**Q: Will this work on Linux?**  
A: Yes. Tested on Ubuntu 22.04+.

**Q: What file formats are supported?**  
A: Currently PDF only. DOCX, TXT, Excel, and images are planned.

---

## Future Improvements

- **DOCX support** — Word document ingestion
- **OCR** — Scanned document support via Tesseract
- **Voice Input** — Speech-to-text for queries
- **Multi-user** — Role-based access control
- **Docker** — One-command deployment
- **Admin Dashboard** — Usage statistics and management

---

## Changelog

## v2.0.0 (Latest)

### Added
- Session-aware streaming chat with `/chat/stream`
- Direct LLM chat with `/chat/normal`
- Document preview, rename, and re-embed actions
- Chunk browsing, editing, filtering, and re-embedding
- Analytics dashboard and installed-model discovery

### Changed
- Updated the retrieval pipeline to use hybrid search and re-ranking
- Reduced chunk size and overlap for finer-grained retrieval
- Added SQLite persistence for documents, chunks, sessions, and messages
- Expanded backend and frontend configuration options

### Fixed
- Clarified local-only privacy wording
- Removed outdated setup references to missing `.env.example` files
- Aligned installation and API documentation with the current codebase

---

## Contributing

Contributions are welcome!

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes and add tests if applicable
4. Commit: `git commit -m 'Add my feature'`
5. Push: `git push origin feature/my-feature`
6. Open a Pull Request

Please follow the existing code style and keep components modular and well-documented.

---

## License

MIT License — see [LICENSE](LICENSE) for details.

---

## Acknowledgements

Built with:
- [Ollama](https://ollama.com) — local LLM serving
- [LangChain](https://langchain.com) — RAG framework
- [ChromaDB](https://trychroma.com) — vector database
- [SentenceTransformers](https://sbert.net) — local embeddings
- [FastAPI](https://fastapi.tiangolo.com) — Python API framework
- [React](https://react.dev) + [Vite](https://vitejs.dev) — frontend
- [Framer Motion](https://framer.com/motion) — animations

---

*Made with ❤️ for privacy. Your documents belong to you.*

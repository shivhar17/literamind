# LiteraMind AI — System Architecture

## 1. High-Level Overview

LiteraMind AI follows a decoupled client-server architecture:

- **Frontend (`frontend/`)**: React 18 + TypeScript SPA built with Vite and Tailwind CSS. Uses Framer Motion for UI transitions, Lucide icons, Recharts for dashboard telemetry, and Firebase SDK (with local JWT fallback) for authentication.
- **Backend (`backend/`)**: FastAPI REST service with SQLAlchemy ORM (PostgreSQL/Supabase or local SQLite), PyMuPDF PDF parsing, LangChain text splitting, Sentence Transformers embeddings (`all-MiniLM-L6-v2`), ChromaDB persistent vector storage, Gemini LLM orchestration via `langchain-google-genai`, and ReportLab PDF generation.

## 2. RAG Pipeline Workflow

1. **Ingestion (`POST /papers/upload`)**:
   - Validates `.pdf` extension, `%PDF-` magic header, and max file size (`MAX_UPLOAD_SIZE_MB`).
   - PyMuPDF extracts clean page-indexed text (`page_number` 1..N) and metadata (title, authors, publication year, abstract, keywords).
   - `RecursiveCharacterTextSplitter` splits each page into overlapping chunks (`chunk_size=1000`, `chunk_overlap=180`).
   - `SentenceTransformer("all-MiniLM-L6-v2")` embeds chunks and stores them in ChromaDB collection `literamind_papers` with metadata:
     - `document_id`
     - `paper_title`
     - `page_number`
     - `chunk_id`
     - `user_id`

2. **Retrieval & Grounded Generation (`POST /ai/chat`, `POST /ai/chat/stream`)**:
   - Every ChromaDB query applies a mandatory `where` filter matching `user_id` (and selected `document_id`s), preventing cross-tenant data leakage.
   - Retrieved chunks are formatted into numbered source blocks with paper titles and page numbers.
   - Gemini is instructed to answer strictly from those excerpts or explicitly return `INSUFFICIENT_INFO:` when evidence is missing.
   - Citations (`paper_id`, `paper_title`, `page_number`, `excerpt`) are persisted in `chat_messages`.

3. **Synthesis & Export (`POST /ai/*`, `POST /reports/generate`)**:
   - Summarization, multi-paper comparison, literature review generation, and research gap analysis retrieve targeted chunks from each selected paper.
   - ReportLab compiles structured academic PDFs with headers, tables, references, and page numbers.

## 3. Database Schema

- `users`: User identity (`id`, `firebase_uid`, `email`, `full_name`, `password_hash`, `auth_provider`, `created_at`).
- `papers`: Uploaded PDF metadata and indexing status (`id`, `user_id`, `filename`, `storage_path`, `title`, `authors_json`, `publication_year`, `abstract`, `keywords_json`, `page_count`, `chunk_count`, `status`, `project_name`, `uploaded_at`).
- `chat_sessions` & `chat_messages`: Persistent multi-paper conversation history and citations.
- `reports`: Generated PDF report archive (`id`, `user_id`, `title`, `report_type`, `paper_ids_json`, `file_path`, `created_at`).

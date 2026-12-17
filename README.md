# LiteraMind AI — Intelligent Research Paper Assistant

LiteraMind AI is a full-stack AI/ML and NLP web application for uploading, indexing, querying, summarizing, comparing, and synthesizing academic research papers in PDF format with verifiable page-level citations and ReportLab PDF exports.

## Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Recharts, Firebase Auth
- **Backend**: Python, FastAPI, SQLAlchemy (PostgreSQL / Supabase or SQLite), LangChain, PyMuPDF, ReportLab
- **AI / Vector Search**: Google Gemini API (`langchain-google-genai`), Sentence Transformers (`all-MiniLM-L6-v2`), ChromaDB

## Project Structure

```text
├── frontend/          # React + TypeScript + Tailwind CSS UI
├── backend/           # FastAPI + LangChain + ChromaDB + ReportLab API
├── docs/              # Architecture & project report documentation
└── README.md
```

## Local Setup Instructions

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
```

Edit `backend/.env` and set your **Gemini API key**:
```env
GEMINI_API_KEY=your_actual_gemini_api_key
```

Optional configurations in `backend/.env`:
- **PostgreSQL / Supabase**: Update `DATABASE_URL` (defaults to `sqlite:///./data/literamind.db` for zero-setup local development).
- **Firebase Admin**: Set `FIREBASE_CREDENTIALS_PATH` or `FIREBASE_PROJECT_ID` if enabling Firebase Auth.

Start the FastAPI backend:
```powershell
uvicorn app.main:app --reload --port 8000
```
API docs are available at `http://127.0.0.1:8000/docs`.

### 2. Frontend Setup

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

Open `http://localhost:5173` in your browser.

### 3. Running Backend Tests

```powershell
cd backend
pytest
```

## Key API Endpoints

- `POST /auth/register` · `POST /auth/login` · `GET /auth/me`
- `POST /papers/upload` · `GET /papers` · `GET /papers/{paper_id}` · `DELETE /papers/{paper_id}`
- `POST /ai/chat` · `POST /ai/chat/stream` · `GET /ai/chat/sessions`
- `POST /ai/summarize` · `POST /ai/compare` · `POST /ai/literature-review` · `POST /ai/research-gap`
- `POST /reports/generate` · `GET /reports` · `GET /reports/{report_id}/download`

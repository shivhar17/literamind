# LiteraMind AI — Academic Project Report

## Abstract
LiteraMind AI is an AI/ML and NLP-powered Intelligent Research Paper Assistant designed for college students, engineering researchers, and academic professionals. It automates PDF text extraction, semantic indexing, citation-grounded Q&A, structured summarization, multi-paper comparison, literature review drafting, research gap discovery, and academic PDF report generation.

## Problem Statement
Researchers spend substantial time manually reading dense academic PDFs, cross-referencing methodologies across multiple studies, and organizing literature reviews while risking citation errors or unverified claims.

## Proposed System
LiteraMind AI integrates:
- **Document Processing**: PyMuPDF extracts page-level text and bibliographic metadata.
- **Semantic Representation**: Sentence Transformers (`all-MiniLM-L6-v2`) encode text chunks into dense vectors persisted in ChromaDB with strict user-level metadata filtering.
- **Grounded Generation**: Gemini API via LangChain generates answers, structured summaries, comparative tables, literature reviews, and research gap hypotheses anchored strictly to retrieved PDF excerpts.
- **Report Export**: ReportLab renders clean, paginated academic PDFs.

## Key Modules Implemented
1. **Authentication & Security**: Dual-mode authentication (Firebase Auth + JWT/bcrypt), per-user SQL and ChromaDB isolation, PDF validation, and environment-based secret management.
2. **Research Library & Dashboard**: Multi-PDF drag-and-drop upload, metadata search/filtering, Recharts telemetry, and project grouping.
3. **AI Research Chat**: Single and multi-paper Q&A with Server-Sent Events (SSE) streaming, conversation history, suggested questions, verbatim page citations, and insufficient-information detection.
4. **AI Paper Summarizer**: Six summary modes mapped onto seven structured academic sections.
5. **Paper Comparison & Literature Review**: 2–5 paper comparison matrix plus synthesized academic chapters with verified reference lists.
6. **Research Gap Analysis**: Identifies common themes, underexplored areas, limitations, and conflicting findings clearly labeled as AI-generated hypotheses requiring verification.

## Future Enhancements
- OCR support (Tesseract / Vision) for scanned legacy PDFs.
- BibTeX / RIS import and export integration.
- Collaborative shared team workspaces with role-based permissions.

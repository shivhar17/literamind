from typing import Any, Dict, List

from app.rag.vector_store import RetrievedChunk, query_chunks, upsert_document_chunks
from app.utils.pdf_parser import ParsedPdfDocument

_text_splitter: Any = None


def _get_text_splitter():
    global _text_splitter
    if _text_splitter is None:
        from langchain_text_splitters import RecursiveCharacterTextSplitter

        _text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=180,
            separators=["\n\n", "\n", ". ", " ", ""],
        )
    return _text_splitter


def index_parsed_document(
    user_id: str,
    document_id: str,
    parsed: ParsedPdfDocument,
) -> int:
    splitter = _get_text_splitter()
    chunk_records: List[Dict[str, Any]] = []
    counter = 0

    for page in parsed.pages:
        splits = splitter.split_text(page.text)
        for piece in splits:
            cleaned = piece.strip()
            if len(cleaned) < 25:
                continue
            counter += 1
            chunk_id = f"{document_id}_p{page.page_number}_c{counter}"
            chunk_records.append(
                {
                    "chunk_id": chunk_id,
                    "document_id": document_id,
                    "paper_title": parsed.title,
                    "page_number": page.page_number,
                    "user_id": user_id,
                    "text": cleaned,
                }
            )

    return upsert_document_chunks(chunk_records)


def retrieve_relevant_context(
    user_id: str,
    query: str,
    paper_ids: List[str],
    top_k: int = 10,
) -> List[RetrievedChunk]:
    fetch_k = max(top_k, len(paper_ids) * 4)
    primary = query_chunks(
        user_id=user_id,
        query=query,
        paper_ids=paper_ids,
        top_k=min(fetch_k, 16),
    )

    broad_terms = (
        "objective",
        "purpose",
        "goal",
        "summary",
        "summarize",
        "overview",
        "about",
        "happened",
        "explain",
        "flowchart",
        "workflow",
        "architecture",
        "pipeline",
        "method",
        "methodology",
        "dataset",
        "finding",
        "result",
        "limitation",
        "conclusion",
    )
    q_lower = query.lower()
    if any(term in q_lower for term in broad_terms) or len(query.split()) <= 4:
        supplemental = query_chunks(
            user_id=user_id,
            query="abstract introduction main objective proposed methodology workflow dataset results",
            paper_ids=paper_ids,
            top_k=min(len(paper_ids) * 3 + 3, 10),
        )
        seen = {c.chunk_id for c in primary}
        merged = list(primary)
        for ch in supplemental:
            if ch.chunk_id not in seen:
                seen.add(ch.chunk_id)
                merged.append(ch)
        return merged[:top_k]

    return primary[:top_k]

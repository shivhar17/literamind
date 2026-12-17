import html
import re
from dataclasses import dataclass
from pathlib import Path
from typing import List, Optional

import pymupdf as fitz  # PyMuPDF


@dataclass
class PageText:
    page_number: int
    text: str


@dataclass
class ParsedPdfDocument:
    title: str
    authors: List[str]
    publication_year: Optional[int]
    abstract: str
    keywords: List[str]
    pages: List[PageText]
    full_text_excerpt: str


def _clean_whitespace(text: str) -> str:
    unescaped = html.unescape(text)
    return re.sub(r"[ \t]+", " ", re.sub(r"\n{3,}", "\n\n", unescaped)).strip()


def _extract_year(text: str, metadata_date: str = "") -> Optional[int]:
    for source in (metadata_date, text[:2500]):
        match = re.search(r"\b(19[89]\d|20[0-3]\d)\b", source or "")
        if match:
            year = int(match.group(1))
            if 1980 <= year <= 2030:
                return year
    return None


def _extract_abstract(first_pages_text: str) -> str:
    match = re.search(
        r"(?:^|\n)\s*abstract\s*[:.\-]?\s*\n?(.*?)(?:\n\s*(?:1\.?\s+introduction|keywords|index terms|introduction)\b)",
        first_pages_text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if match:
        candidate = _clean_whitespace(match.group(1))
        if len(candidate) > 40:
            return candidate[:2000]

    # Fallback: take first substantial paragraph on page 1
    paragraphs = [p.strip() for p in first_pages_text.split("\n\n") if len(p.strip()) > 120]
    if paragraphs:
        return _clean_whitespace(paragraphs[0])[:1200]
    return ""


def _extract_keywords(first_pages_text: str) -> List[str]:
    match = re.search(
        r"(?:keywords|index terms)\s*[:\-—]\s*(.+?)(?:\n\s*\n|\n\s*1\.?\s+introduction|\n[A-Z][a-z]+:)",
        first_pages_text,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if not match:
        return []
    raw = match.group(1).replace("\n", " ")
    parts = re.split(r"[,;·•]", raw)
    cleaned = [p.strip(" .") for p in parts if 2 <= len(p.strip(" .")) <= 48]
    return cleaned[:10]


def _extract_title_and_authors(doc: fitz.Document, first_page_text: str, fallback_filename: str):
    meta = doc.metadata or {}
    meta_title = (meta.get("title") or "").strip()
    meta_author = (meta.get("author") or "").strip()

    lines = [ln.strip() for ln in first_page_text.splitlines() if ln.strip()]

    title = ""
    if meta_title and len(meta_title) >= 6 and "untitled" not in meta_title.lower():
        title = meta_title
    else:
        # Try largest font span on page 1
        try:
            page0 = doc[0]
            blocks = page0.get_text("dict").get("blocks", [])
            best_size = 0.0
            best_lines: List[str] = []
            for block in blocks:
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        txt = span.get("text", "").strip()
                        sz = float(span.get("size", 0))
                        if len(txt) < 4:
                            continue
                        if sz > best_size + 0.5:
                            best_size = sz
                            best_lines = [txt]
                        elif abs(sz - best_size) <= 0.5:
                            best_lines.append(txt)
            candidate = _clean_whitespace(" ".join(best_lines))
            if 8 <= len(candidate) <= 220:
                title = candidate
        except Exception:
            pass

    if not title:
        for ln in lines[:6]:
            if 8 <= len(ln) <= 180 and not ln.lower().startswith(("arxiv:", "http", "doi")):
                title = ln
                break

    if not title:
        title = Path(fallback_filename).stem.replace("_", " ").replace("-", " ")

    authors: List[str] = []
    if meta_author:
        authors = [a.strip() for a in re.split(r"[,;&]", meta_author) if a.strip()][:8]
    elif len(lines) >= 2:
        # Heuristic: line right after title if short & name-like
        for ln in lines[1:5]:
            if (
                "," in ln
                and len(ln) < 160
                and "@" not in ln
                and not re.search(r"\b(abstract|university|department|institute)\b", ln, re.I)
            ):
                authors = [a.strip() for a in ln.split(",") if 2 <= len(a.strip()) <= 50][:8]
                break

    return html.unescape(title)[:500], [html.unescape(a) for a in authors]


def parse_pdf(file_path: str, original_filename: str) -> ParsedPdfDocument:
    with fitz.open(file_path) as doc:
        if doc.page_count == 0:
            raise ValueError("PDF contains zero pages.")

        pages: List[PageText] = []
        for idx, page in enumerate(doc):
            raw_text = page.get_text("text") or ""
            cleaned = _clean_whitespace(raw_text)
            if cleaned:
                pages.append(PageText(page_number=idx + 1, text=cleaned))

        if not pages:
            raise ValueError(
                "No extractable text found in PDF. Scanned image-only PDFs are not supported without OCR."
            )

        first_two_text = "\n\n".join(p.text for p in pages[:2])
        title, authors = _extract_title_and_authors(doc, pages[0].text, original_filename)
        meta_date = (doc.metadata or {}).get("creationDate", "") or (doc.metadata or {}).get(
            "modDate", ""
        )
        year = _extract_year(first_two_text, meta_date)
        abstract = _extract_abstract(first_two_text)
        keywords = _extract_keywords(first_two_text)
        full_excerpt = "\n\n".join(p.text for p in pages[:4])[:8000]

        return ParsedPdfDocument(
            title=title,
            authors=authors,
            publication_year=year,
            abstract=abstract,
            keywords=keywords,
            pages=pages,
            full_text_excerpt=full_excerpt,
        )

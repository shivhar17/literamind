import html
import json
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.config import settings
from app.database.session import get_db
from app.models.db_models import Paper, User, new_uuid
from app.models.schemas import FailedUploadItem, PaperOut, UploadResponse
from app.rag.pipeline import index_parsed_document
from app.rag.vector_store import delete_document_chunks
from app.utils.pdf_parser import parse_pdf

router = APIRouter(prefix="/papers", tags=["Papers"])


def _to_paper_out(p: Paper) -> PaperOut:
    return PaperOut(
        id=p.id,
        user_id=p.user_id,
        filename=p.filename,
        title=html.unescape(p.title),
        authors=[html.unescape(a) for a in json.loads(p.authors_json or "[]")],
        publication_year=p.publication_year,
        abstract=html.unescape(p.abstract),
        keywords=json.loads(p.keywords_json or "[]"),
        page_count=p.page_count,
        chunk_count=p.chunk_count,
        file_size_bytes=p.file_size_bytes,
        status=p.status,
        error_message=p.error_message,
        project_name=p.project_name,
        uploaded_at=p.uploaded_at,
    )


@router.post("/upload", response_model=UploadResponse)
async def upload_papers(
    files: List[UploadFile] = File(...),
    project_name: Optional[str] = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not files:
        raise HTTPException(status_code=400, detail="At least one PDF file is required.")

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    user_upload_dir = Path(settings.UPLOAD_DIR) / current_user.id
    user_upload_dir.mkdir(parents=True, exist_ok=True)

    uploaded_papers: List[PaperOut] = []
    failed_items: List[FailedUploadItem] = []

    for upload in files:
        orig_name = Path(upload.filename or "document.pdf").name
        if not orig_name.lower().endswith(".pdf"):
            failed_items.append(
                FailedUploadItem(filename=orig_name, reason="Only PDF files are accepted.")
            )
            continue

        raw_bytes = await upload.read()
        if len(raw_bytes) == 0:
            failed_items.append(FailedUploadItem(filename=orig_name, reason="File is empty."))
            continue
        if len(raw_bytes) > max_bytes:
            failed_items.append(
                FailedUploadItem(
                    filename=orig_name,
                    reason=f"Exceeds max file size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
                )
            )
            continue
        if not raw_bytes.startswith(b"%PDF-"):
            failed_items.append(
                FailedUploadItem(filename=orig_name, reason="Invalid PDF file header.")
            )
            continue

        paper_id = new_uuid()
        dest_path = user_upload_dir / f"{paper_id}.pdf"
        dest_path.write_bytes(raw_bytes)

        paper = Paper(
            id=paper_id,
            user_id=current_user.id,
            filename=orig_name,
            storage_path=str(dest_path),
            title=Path(orig_name).stem,
            file_size_bytes=len(raw_bytes),
            status="processing",
            project_name=project_name.strip() if project_name and project_name.strip() else None,
        )
        db.add(paper)
        db.commit()
        db.refresh(paper)

        try:
            parsed = parse_pdf(str(dest_path), orig_name)
            chunk_count = index_parsed_document(
                user_id=current_user.id,
                document_id=paper.id,
                parsed=parsed,
            )
            paper.title = parsed.title
            paper.authors_json = json.dumps(parsed.authors)
            paper.publication_year = parsed.publication_year
            paper.abstract = parsed.abstract
            paper.keywords_json = json.dumps(parsed.keywords)
            paper.page_count = len(parsed.pages)
            paper.chunk_count = chunk_count
            paper.full_text_excerpt = parsed.full_text_excerpt
            paper.status = "ready"
            db.commit()
            db.refresh(paper)
            uploaded_papers.append(_to_paper_out(paper))
        except Exception as exc:
            paper.status = "failed"
            paper.error_message = str(exc)
            db.commit()
            failed_items.append(FailedUploadItem(filename=orig_name, reason=str(exc)))

    return UploadResponse(papers=uploaded_papers, failed=failed_items)


@router.get("", response_model=List[PaperOut])
def list_papers(
    search: Optional[str] = Query(default=None),
    year: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Paper).filter(Paper.user_id == current_user.id)
    if year and year != "all" and year.isdigit():
        query = query.filter(Paper.publication_year == int(year))
    if status_filter and status_filter != "all":
        query = query.filter(Paper.status == status_filter)

    papers = query.order_by(Paper.uploaded_at.desc()).all()
    if search and search.strip():
        q = search.strip().lower()
        papers = [
            p
            for p in papers
            if q in p.title.lower()
            or q in p.filename.lower()
            or q in p.abstract.lower()
            or q in p.authors_json.lower()
            or q in p.keywords_json.lower()
        ]
    return [_to_paper_out(p) for p in papers]


@router.get("/{paper_id}", response_model=PaperOut)
def get_paper(
    paper_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = (
        db.query(Paper)
        .filter(Paper.id == paper_id, Paper.user_id == current_user.id)
        .first()
    )
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")
    return _to_paper_out(paper)


@router.delete("/{paper_id}")
def delete_paper(
    paper_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = (
        db.query(Paper)
        .filter(Paper.id == paper_id, Paper.user_id == current_user.id)
        .first()
    )
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")

    try:
        delete_document_chunks(user_id=current_user.id, document_id=paper.id)
    except Exception:
        pass

    try:
        Path(paper.storage_path).unlink(missing_ok=True)
    except Exception:
        pass

    db.delete(paper)
    db.commit()
    return {"deleted": True, "id": paper_id}

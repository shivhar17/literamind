import json
from pathlib import Path
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.config import settings
from app.database.session import get_db
from app.models.db_models import Report, User, new_uuid
from app.models.schemas import ReportGenerateRequest, ReportOut
from app.services.report_service import build_pdf_report

router = APIRouter(prefix="/reports", tags=["PDF Reports"])


def _to_report_out(rep: Report) -> ReportOut:
    return ReportOut(
        id=rep.id,
        user_id=rep.user_id,
        title=rep.title,
        report_type=rep.report_type,  # type: ignore[arg-type]
        paper_ids=json.loads(rep.paper_ids_json or "[]"),
        created_at=rep.created_at,
    )


@router.post("/generate", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: ReportGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report_id = new_uuid()
    user_report_dir = Path(settings.REPORTS_DIR) / current_user.id
    user_report_dir.mkdir(parents=True, exist_ok=True)
    pdf_path = str(user_report_dir / f"{report_id}.pdf")

    content_dict = payload.content if isinstance(payload.content, dict) else {"data": payload.content}
    build_pdf_report(
        output_path=pdf_path,
        title=payload.title,
        report_type=payload.report_type,
        content=content_dict,
    )

    record = Report(
        id=report_id,
        user_id=current_user.id,
        title=payload.title,
        report_type=payload.report_type,
        paper_ids_json=json.dumps(payload.paper_ids),
        file_path=pdf_path,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return _to_report_out(record)


@router.get("", response_model=List[ReportOut])
def list_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    reports = (
        db.query(Report)
        .filter(Report.user_id == current_user.id)
        .order_by(Report.created_at.desc())
        .all()
    )
    return [_to_report_out(r) for r in reports]


@router.get("/{report_id}/download")
def download_report(
    report_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = (
        db.query(Report)
        .filter(Report.id == report_id, Report.user_id == current_user.id)
        .first()
    )
    if not report or not Path(report.file_path).exists():
        raise HTTPException(status_code=404, detail="Report PDF not found.")

    safe_name = "".join(c if c.isalnum() or c in " -_" else "_" for c in report.title).strip()
    filename = f"{safe_name or 'LiteraMind-Report'}.pdf"
    return FileResponse(
        path=report.file_path,
        media_type="application/pdf",
        filename=filename,
    )

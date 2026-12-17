import html
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.db_models import ChatMessage, ChatSession, Paper, Report, User

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


def _paper_to_dict(p: Paper):
    return {
        "id": p.id,
        "user_id": p.user_id,
        "filename": p.filename,
        "title": html.unescape(p.title),
        "authors": [html.unescape(a) for a in json.loads(p.authors_json or "[]")],
        "publication_year": p.publication_year,
        "abstract": html.unescape(p.abstract),
        "keywords": json.loads(p.keywords_json or "[]"),
        "page_count": p.page_count,
        "chunk_count": p.chunk_count,
        "file_size_bytes": p.file_size_bytes,
        "status": p.status,
        "error_message": p.error_message,
        "project_name": p.project_name,
        "uploaded_at": p.uploaded_at,
    }


@router.get("/overview")
def get_dashboard_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = (
        db.query(Paper)
        .filter(Paper.user_id == current_user.id)
        .order_by(Paper.uploaded_at.desc())
        .all()
    )
    sessions = db.query(ChatSession).filter(ChatSession.user_id == current_user.id).all()
    reports = db.query(Report).filter(Report.user_id == current_user.id).all()

    project_map = defaultdict(list)
    for p in papers:
        if p.project_name:
            project_map[p.project_name].append(p)

    recent_projects = [
        {
            "name": name,
            "paper_count": len(items),
            "last_updated": max(item.uploaded_at for item in items),
        }
        for name, items in project_map.items()
    ]
    recent_projects.sort(key=lambda x: x["last_updated"], reverse=True)

    # Build 6-day activity series
    today = datetime.now(timezone.utc).date()
    session_ids = [s.id for s in sessions]
    user_queries = (
        db.query(ChatMessage)
        .filter(ChatMessage.session_id.in_(session_ids), ChatMessage.role == "user")
        .all()
        if session_ids
        else []
    )

    series = []
    for offset in range(5, -1, -1):
        day = today - timedelta(days=offset)
        series.append(
            {
                "label": day.strftime("%b %d"),
                "papers": sum(1 for p in papers if p.uploaded_at.date() == day),
                "queries": sum(1 for q in user_queries if q.created_at.date() == day),
                "reports": sum(1 for r in reports if r.created_at.date() == day),
            }
        )

    return {
        "stats": {
            "total_papers": len(papers),
            "total_sessions": len(sessions),
            "reports_generated": len(reports),
            "active_projects": len(project_map),
        },
        "recent_projects": recent_projects[:5],
        "recent_papers": [_paper_to_dict(p) for p in papers[:6]],
        "activity_series": series,
    }

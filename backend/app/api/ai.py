import json
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.config import settings
from app.database.session import get_db
from app.models.db_models import ChatMessage, ChatSession, Paper, User, new_uuid, utc_now
from app.models.schemas import (
    ChatMessageOut,
    ChatRequest,
    ChatResponse,
    ChatSessionOut,
    CompareRequest,
    ComparisonResultOut,
    LiteratureReviewOut,
    LiteratureReviewRequest,
    PptTemplateStyle,
    PresentationDeckOut,
    ResearchGapRequest,
    ResearchGapResultOut,
    StructuredSummaryOut,
    SummarizeRequest,
)
from app.services.llm_service import (
    _chunks_to_citations,
    analyze_research_gaps,
    answer_question,
    generate_chat_visual_spec,
    generate_comparison,
    generate_literature_review,
    generate_presentation_deck,
    generate_summary,
    should_attach_visual_spec,
    stream_question_answer,
)
from app.services.ppt_service import build_presentation_pptx

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])


def _get_owned_ready_papers(db: Session, user_id: str, paper_ids: List[str]) -> List[Paper]:
    papers = (
        db.query(Paper)
        .filter(Paper.user_id == user_id, Paper.id.in_(paper_ids), Paper.status == "ready")
        .all()
    )
    if not papers or len(papers) != len(set(paper_ids)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="One or more selected papers were not found or are not indexed yet.",
        )
    by_id = {p.id: p for p in papers}
    return [by_id[pid] for pid in paper_ids]


def _get_or_create_session(
    db: Session, user_id: str, paper_ids: List[str], first_question: str, session_id: str | None
) -> ChatSession:
    if session_id:
        session = (
            db.query(ChatSession)
            .filter(ChatSession.id == session_id, ChatSession.user_id == user_id)
            .first()
        )
        if not session:
            raise HTTPException(status_code=404, detail="Chat session not found.")
        session.paper_ids_json = json.dumps(paper_ids)
        session.updated_at = utc_now()
        db.commit()
        return session

    title = first_question.strip()[:60] + ("..." if len(first_question.strip()) > 60 else "")
    session = ChatSession(
        user_id=user_id,
        title=title or "Research Chat",
        paper_ids_json=json.dumps(paper_ids),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def _message_to_out(msg: ChatMessage) -> ChatMessageOut:
    visual_spec = None
    if msg.visual_spec_json:
        try:
            visual_spec = json.loads(msg.visual_spec_json)
        except Exception:
            visual_spec = None
    return ChatMessageOut(
        id=msg.id,
        role="user" if msg.role == "user" else "assistant",
        content=msg.content,
        citations=json.loads(msg.citations_json or "[]"),
        visual_spec=visual_spec,
        insufficient_info=bool(msg.insufficient_info),
        created_at=msg.created_at,
    )


@router.get("/chat/sessions", response_model=List[ChatSessionOut])
def list_chat_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(ChatSession)
        .filter(ChatSession.user_id == current_user.id)
        .order_by(ChatSession.updated_at.desc())
        .all()
    )
    return [
        ChatSessionOut(
            id=s.id,
            title=s.title,
            paper_ids=json.loads(s.paper_ids_json or "[]"),
            messages=[_message_to_out(m) for m in s.messages],
            created_at=s.created_at,
            updated_at=s.updated_at,
        )
        for s in sessions
    ]


@router.delete("/chat/sessions/{session_id}")
def delete_chat_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(ChatSession)
        .filter(ChatSession.id == session_id, ChatSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=404, detail="Chat session not found.")
    db.delete(session)
    db.commit()
    return {"deleted": True}


@router.post("/chat", response_model=ChatResponse)
def ai_chat(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = _get_owned_ready_papers(db, current_user.id, payload.paper_ids)
    session = _get_or_create_session(
        db, current_user.id, payload.paper_ids, payload.question, payload.session_id
    )

    history = [(m.role, m.content) for m in session.messages]
    user_msg = ChatMessage(session_id=session.id, role="user", content=payload.question)
    db.add(user_msg)
    db.commit()

    answer_text, citations, insufficient = answer_question(
        user_id=current_user.id,
        question=payload.question,
        paper_ids=payload.paper_ids,
        history=history,
        papers=papers,
    )

    visual_spec = None
    if not insufficient and should_attach_visual_spec(payload.question):
        visual_spec = generate_chat_visual_spec(current_user.id, payload.question, papers)

    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=answer_text,
        citations_json=json.dumps([c.model_dump() for c in citations]),
        visual_spec_json=json.dumps(visual_spec.model_dump()) if visual_spec else None,
        insufficient_info=1 if insufficient else 0,
    )
    session.updated_at = utc_now()
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(session_id=session.id, message=_message_to_out(assistant_msg))


@router.post("/chat/stream")
def ai_chat_stream(
    payload: ChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = _get_owned_ready_papers(db, current_user.id, payload.paper_ids)
    session = _get_or_create_session(
        db, current_user.id, payload.paper_ids, payload.question, payload.session_id
    )
    history = [(m.role, m.content) for m in session.messages]

    user_msg = ChatMessage(session_id=session.id, role="user", content=payload.question)
    db.add(user_msg)
    db.commit()

    token_iter, retrieved_chunks = stream_question_answer(
        user_id=current_user.id,
        question=payload.question,
        paper_ids=payload.paper_ids,
        history=history,
        papers=papers,
    )

    def event_generator():
        accumulated = []
        try:
            for token in token_iter:
                accumulated.append(token)
                yield f"data: {json.dumps({'type': 'token', 'delta': token})}\n\n"

            full_text = "".join(accumulated).strip()
            insufficient = full_text.startswith("INSUFFICIENT_INFO:")
            clean_text = (
                full_text.replace("INSUFFICIENT_INFO:", "", 1).strip() if insufficient else full_text
            )
            citations = [] if insufficient else _chunks_to_citations(retrieved_chunks, limit=5)

            visual_spec = None
            if not insufficient and should_attach_visual_spec(payload.question):
                visual_spec = generate_chat_visual_spec(current_user.id, payload.question, papers)

            assistant_msg = ChatMessage(
                session_id=session.id,
                role="assistant",
                content=clean_text,
                citations_json=json.dumps([c.model_dump() for c in citations]),
                visual_spec_json=json.dumps(visual_spec.model_dump()) if visual_spec else None,
                insufficient_info=1 if insufficient else 0,
            )
            session.updated_at = utc_now()
            db.add(assistant_msg)
            db.commit()
            db.refresh(assistant_msg)

            done_payload = {
                "type": "done",
                "session_id": session.id,
                "message": _message_to_out(assistant_msg).model_dump(mode="json"),
            }
            yield f"data: {json.dumps(done_payload)}\n\n"
        except Exception as exc:
            err_detail = getattr(exc, "detail", str(exc))
            yield f"data: {json.dumps({'type': 'error', 'detail': err_detail})}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@router.post("/summarize", response_model=StructuredSummaryOut)
def summarize_paper(
    payload: SummarizeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = _get_owned_ready_papers(db, current_user.id, [payload.paper_id])
    return generate_summary(current_user.id, papers[0], payload.summary_type)


@router.post("/compare", response_model=ComparisonResultOut)
def compare_papers(
    payload: CompareRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = _get_owned_ready_papers(db, current_user.id, payload.paper_ids)
    return generate_comparison(current_user.id, papers)


@router.post("/literature-review", response_model=LiteratureReviewOut)
def literature_review(
    payload: LiteratureReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = _get_owned_ready_papers(db, current_user.id, payload.paper_ids)
    return generate_literature_review(current_user.id, papers, payload.topic)


@router.post("/research-gap", response_model=ResearchGapResultOut)
def research_gap(
    payload: ResearchGapRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    papers = _get_owned_ready_papers(db, current_user.id, payload.paper_ids)
    return analyze_research_gaps(current_user.id, papers)


@router.post("/presentations/generate", response_model=PresentationDeckOut)
async def generate_presentation(
    paper_ids: str = Form(...),
    template_style: PptTemplateStyle = Form(default="academic_review"),
    subtitle: str = Form(default="RESEARCH REVIEW PRESENTATION"),
    institution: str = Form(default="Academic Institution"),
    department: str = Form(default="Department of Information Technology"),
    presenters: str = Form(default="Research Team"),
    project_guide: str = Form(default="Faculty Guide"),
    custom_title: Optional[str] = Form(default=None),
    template_file: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        parsed_ids = json.loads(paper_ids)
        if not isinstance(parsed_ids, list) or len(parsed_ids) == 0:
            raise ValueError()
    except Exception:
        raise HTTPException(status_code=400, detail="Select at least one indexed paper.")

    papers = _get_owned_ready_papers(db, current_user.id, parsed_ids[:5])
    deck_id = new_uuid()

    user_ppt_dir = Path(settings.REPORTS_DIR) / current_user.id / "presentations"
    user_ppt_dir.mkdir(parents=True, exist_ok=True)
    custom_tpl_path: Optional[str] = None

    if template_file and template_file.filename:
        if not template_file.filename.lower().endswith(".pptx"):
            raise HTTPException(status_code=400, detail="Custom template must be a .pptx file.")
        tpl_bytes = await template_file.read()
        custom_tpl_path = str(user_ppt_dir / f"{deck_id}_template.pptx")
        Path(custom_tpl_path).write_bytes(tpl_bytes)

    deck = generate_presentation_deck(
        user_id=current_user.id,
        papers=papers,
        deck_id=deck_id,
        template_style=template_style,
        subtitle=subtitle,
        institution=institution,
        department=department,
        presenters=presenters,
        project_guide=project_guide,
        custom_title=custom_title,
    )

    pptx_path = str(user_ppt_dir / f"{deck_id}.pptx")
    build_presentation_pptx(deck, pptx_path, custom_template_path=custom_tpl_path)
    return deck


@router.get("/presentations/{deck_id}/download")
def download_presentation(
    deck_id: str,
    current_user: User = Depends(get_current_user),
):
    pptx_path = Path(settings.REPORTS_DIR) / current_user.id / "presentations" / f"{deck_id}.pptx"
    if not pptx_path.exists():
        raise HTTPException(status_code=404, detail="Generated presentation file not found.")
    return FileResponse(
        path=str(pptx_path),
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        filename="LiteraMind-Research-Presentation.pptx",
    )

import os
from pathlib import Path
from unittest.mock import patch

import pymupdf as fitz
import pytest
from fastapi.testclient import TestClient

os.environ["DATABASE_URL"] = "sqlite:///./data/test_literamind.db"
os.environ["CHROMA_PERSIST_DIR"] = "./data/test_chroma"
os.environ["UPLOAD_DIR"] = "./data/test_uploads"
os.environ["REPORTS_DIR"] = "./data/test_reports"

from app.database.session import engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.schemas import (  # noqa: E402
    CitationOut,
    ComparisonResultOut,
    LiteratureReviewOut,
    ResearchGapResultOut,
    StructuredSummaryOut,
)
from app.rag.vector_store import delete_document_chunks, query_chunks, upsert_document_chunks  # noqa: E402
from app.utils.pdf_parser import parse_pdf  # noqa: E402


def _make_sample_pdf_bytes(title_text: str, body_text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), title_text, fontsize=16)
    page.insert_text((72, 110), "Abstract\n" + body_text, fontsize=11)
    data = doc.tobytes()
    doc.close()
    return data


@pytest.fixture(scope="module")
def client():
    db_file = Path("./data/test_literamind.db")
    if db_file.exists():
        engine.dispose()
        db_file.unlink()
    with TestClient(app) as c:
        yield c
    engine.dispose()
    if db_file.exists():
        db_file.unlink()


def test_end_to_end_api_and_pdf_reports(client: TestClient):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # Register two users to verify strict tenant isolation
    reg_a = client.post(
        "/auth/register",
        json={
            "email": "alice@example.com",
            "password": "password123",
            "full_name": "Alice Researcher",
        },
    )
    assert reg_a.status_code == 201
    token_a = reg_a.json()["access_token"]

    login_a = client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "password123"},
    )
    assert login_a.status_code == 200

    reg_b = client.post(
        "/auth/register",
        json={
            "email": "bob@example.com",
            "password": "password123",
            "full_name": "Bob Researcher",
        },
    )
    assert reg_b.status_code == 201
    token_b = reg_b.json()["access_token"]

    # Reject non-PDF uploads
    bad_upload = client.post(
        "/papers/upload",
        headers={"Authorization": f"Bearer {token_a}"},
        files=[("files", ("notes.txt", b"not a pdf", "text/plain"))],
    )
    assert bad_upload.status_code == 200
    assert len(bad_upload.json()["failed"]) == 1

    # Upload two valid PDFs
    pdf_1 = _make_sample_pdf_bytes(
        "Neural Retrieval Systems 2025",
        "Evaluates dense retrieval models on MS MARCO with Recall@10 metrics.",
    )
    pdf_2 = _make_sample_pdf_bytes(
        "Sparse Lexical Indexing 2024",
        "Evaluates BM25 lexical retrieval baselines on BEIR benchmarks.",
    )
    with patch("app.api.papers.index_parsed_document", return_value=3):
        up = client.post(
            "/papers/upload",
            headers={"Authorization": f"Bearer {token_a}"},
            files=[
                ("files", ("neural_retrieval.pdf", pdf_1, "application/pdf")),
                ("files", ("sparse_indexing.pdf", pdf_2, "application/pdf")),
            ],
            data={"project_name": "RAG Survey"},
        )
    assert up.status_code == 200
    papers = up.json()["papers"]
    assert len(papers) == 2
    paper_ids = [p["id"] for p in papers]

    # Search filter works
    search_res = client.get(
        "/papers?search=Neural",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert search_res.status_code == 200
    assert len(search_res.json()) == 1

    # User B cannot access User A's papers
    forbidden = client.get(
        f"/papers/{paper_ids[0]}",
        headers={"Authorization": f"Bearer {token_b}"},
    )
    assert forbidden.status_code == 404

    # AI Chat (grounded + citations)
    citations = [
        CitationOut(
            paper_id=paper_ids[0],
            paper_title=papers[0]["title"],
            page_number=1,
            excerpt="Evaluates dense retrieval models on MS MARCO.",
        )
    ]
    with patch(
        "app.api.ai.answer_question",
        return_value=("Dense retrieval uses bi-encoders [Neural Retrieval Systems 2025, p. 1].", citations, False),
    ):
        chat_res = client.post(
            "/ai/chat",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"question": "What dataset was used?", "paper_ids": paper_ids},
        )
    assert chat_res.status_code == 200
    session_id = chat_res.json()["session_id"]
    assert len(chat_res.json()["message"]["citations"]) == 1

    sessions_res = client.get(
        "/ai/chat/sessions",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert sessions_res.status_code == 200
    assert len(sessions_res.json()) == 1

    # Summary + Comparison + Literature Review + Research Gap + ReportLab PDF downloads
    mock_summary = StructuredSummaryOut(
        paper_id=paper_ids[0],
        paper_title=papers[0]["title"],
        summary_type="quick",
        overview="Evaluates dense retrieval on MS MARCO.",
        research_objective="Measure dense retrieval recall.",
        problem_statement="Sparse retrieval misses semantic matches.",
        proposed_method="Bi-encoder dense retrieval.",
        dataset="MS MARCO",
        results="Improved Recall@10.",
        limitations="High index memory footprint.",
        future_scope="Quantized vector compression.",
        citations=citations,
    )
    with patch("app.api.ai.generate_summary", return_value=mock_summary):
        sum_res = client.post(
            "/ai/summarize",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"paper_id": paper_ids[0], "summary_type": "quick"},
        )
    assert sum_res.status_code == 200

    mock_cmp = ComparisonResultOut(
        papers=[
            {
                "paper_id": papers[0]["id"],
                "paper_title": papers[0]["title"],
                "authors": [],
                "publication_year": 2025,
                "research_objective": "Dense retrieval",
                "methodology": "Bi-encoder",
                "dataset": "MS MARCO",
                "algorithms_used": "BERT",
                "evaluation_metrics": "Recall@10",
                "key_findings": "High recall",
                "limitations": "Memory cost",
                "future_scope": "Compression",
            },
            {
                "paper_id": papers[1]["id"],
                "paper_title": papers[1]["title"],
                "authors": [],
                "publication_year": 2024,
                "research_objective": "Lexical baseline",
                "methodology": "Inverted index",
                "dataset": "BEIR",
                "algorithms_used": "BM25",
                "evaluation_metrics": "nDCG@10",
                "key_findings": "Strong zero-shot",
                "limitations": "Vocabulary mismatch",
                "future_scope": "Hybrid fusion",
            },
        ],
        summary={
            "similarities": ["Both target ad-hoc passage retrieval"],
            "differences": ["Dense vectors vs lexical term matching"],
            "strengths": ["Strong semantic vs zero-shot performance"],
            "weaknesses": ["Memory overhead vs lexical mismatch"],
            "common_themes": ["Information Retrieval"],
            "narrative": "Hybrid fusion combines both paradigms.",
        },
    )
    with patch("app.api.ai.generate_comparison", return_value=mock_cmp):
        cmp_res = client.post(
            "/ai/compare",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"paper_ids": paper_ids},
        )
    assert cmp_res.status_code == 200

    mock_lit = LiteratureReviewOut(
        title="Survey on Neural and Lexical Retrieval",
        introduction="Intro [1].",
        background="Background [2].",
        literature_review="Review [1][2].",
        comparative_analysis="Comparison [1][2].",
        research_trends="Hybrid search.",
        research_gaps="Latency reduction.",
        conclusion="Conclusion.",
        references=[f"[1] {papers[0]['title']}", f"[2] {papers[1]['title']}"],
    )
    with patch("app.api.ai.generate_literature_review", return_value=mock_lit):
        lit_res = client.post(
            "/ai/literature-review",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"paper_ids": paper_ids},
        )
    assert lit_res.status_code == 200

    mock_gap = ResearchGapResultOut(
        hypothesis_notice="AI-generated hypotheses requiring verification.",
        commonly_studied_topics=["Passage Retrieval"],
        underexplored_areas=[
            {
                "title": "Low-memory hybrid quantization",
                "description": "Limited evaluation of quantized hybrid indexes.",
                "supporting_papers": [papers[0]["title"]],
                "suggested_direction": "Benchmark 4-bit quantized dense+BM25 pipelines.",
            }
        ],
        limitations_across_papers=[],
        conflicting_findings=[],
        future_directions=[],
    )
    with patch("app.api.ai.analyze_research_gaps", return_value=mock_gap):
        gap_res = client.post(
            "/ai/research-gap",
            headers={"Authorization": f"Bearer {token_a}"},
            json={"paper_ids": paper_ids},
        )
    assert gap_res.status_code == 200

    # Generate & download all 4 ReportLab PDF report types
    for rtype, payload in [
        ("summary", mock_summary.model_dump()),
        ("comparison", mock_cmp.model_dump()),
        ("literature_review", mock_lit.model_dump()),
        ("research_gap", mock_gap.model_dump()),
    ]:
        rep_res = client.post(
            "/reports/generate",
            headers={"Authorization": f"Bearer {token_a}"},
            json={
                "title": f"Test {rtype}",
                "report_type": rtype,
                "paper_ids": paper_ids,
                "content": payload,
            },
        )
        assert rep_res.status_code == 201
        rid = rep_res.json()["id"]
        dl = client.get(f"/reports/{rid}/download", headers={"Authorization": f"Bearer {token_a}"})
        assert dl.status_code == 200
        assert dl.content.startswith(b"%PDF-")

    # Dashboard overview checks
    dash = client.get("/dashboard/overview", headers={"Authorization": f"Bearer {token_a}"})
    assert dash.status_code == 200
    stats = dash.json()["stats"]
    assert stats["total_papers"] == 2
    assert stats["total_sessions"] == 1
    assert stats["reports_generated"] == 4
    assert stats["active_projects"] == 1

    # Delete session & papers
    del_sess = client.delete(
        f"/ai/chat/sessions/{session_id}",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert del_sess.status_code == 200
    for pid in paper_ids:
        assert (
            client.delete(
                f"/papers/{pid}",
                headers={"Authorization": f"Bearer {token_a}"},
            ).status_code
            == 200
        )


def test_pdf_parser_and_chromadb_user_isolation(tmp_path: Path):
    pdf_path = tmp_path / "sample_paper.pdf"
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), "Transformer Attention Survey", fontsize=18)
    page.insert_text((72, 100), "Alice Smith, Bob Jones", fontsize=11)
    page.insert_text(
        (72, 130),
        "Abstract\nWe examine multi-head self-attention mechanisms introduced in 2024.\n"
        "Keywords: attention, transformer, nlp\n1. Introduction\nSelf-attention enables parallel sequence modeling.",
        fontsize=10,
    )
    doc.save(str(pdf_path))
    doc.close()

    parsed = parse_pdf(str(pdf_path), "sample_paper.pdf")
    assert "Transformer Attention Survey" in parsed.title
    assert parsed.publication_year == 2024
    assert "attention" in [k.lower() for k in parsed.keywords]
    assert len(parsed.pages) == 1

    # Verify ChromaDB user_id filtering with deterministic 4-dim vectors
    with (
        patch("app.rag.vector_store.embed_texts", side_effect=lambda texts: [[1.0, 0.0, 0.0, 0.0] for _ in texts]),
        patch("app.rag.vector_store.embed_query", return_value=[1.0, 0.0, 0.0, 0.0]),
    ):
        upsert_document_chunks(
            [
                {
                    "chunk_id": "doc_a_p1_c1",
                    "document_id": "doc_a",
                    "paper_title": "User A Paper",
                    "page_number": 1,
                    "user_id": "user_a",
                    "text": "User A confidential transformer notes.",
                },
                {
                    "chunk_id": "doc_b_p1_c1",
                    "document_id": "doc_b",
                    "paper_title": "User B Paper",
                    "page_number": 1,
                    "user_id": "user_b",
                    "text": "User B confidential diffusion notes.",
                },
            ]
        )

        res_a = query_chunks(user_id="user_a", query="notes", top_k=5)
        assert len(res_a) == 1
        assert res_a[0].document_id == "doc_a"

        res_b = query_chunks(user_id="user_b", query="notes", top_k=5)
        assert len(res_b) == 1
        assert res_b[0].document_id == "doc_b"

        delete_document_chunks("user_a", "doc_a")
        delete_document_chunks("user_b", "doc_b")


def test_ppt_generation_and_download(client: TestClient):
    from app.models.schemas import (
        FlowchartEdgeOut,
        FlowchartNodeOut,
        FlowchartSpecOut,
        MethodologyStepOut,
        PptApplicationCard,
        PptLitReviewRow,
        PresentationDeckOut,
    )

    login_res = client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "password123"},
    )
    assert login_res.status_code == 200
    token_a = login_res.json()["access_token"]

    pdf_bytes = _make_sample_pdf_bytes(
        "Ergonomic Posture Monitoring",
        "MediaPipe Pose and Random Forest posture classification.",
    )
    with patch("app.api.papers.index_parsed_document", return_value=2):
        up = client.post(
            "/papers/upload",
            headers={"Authorization": f"Bearer {token_a}"},
            files=[("files", ("posture.pdf", pdf_bytes, "application/pdf"))],
        )
    assert up.status_code == 200
    paper_id = up.json()["papers"][0]["id"]

    def _mock_deck(**kwargs):
        return PresentationDeckOut(
            deck_id=kwargs["deck_id"],
            title="Ergonomic Posture Monitoring",
            subtitle=kwargs["subtitle"],
            institution=kwargs["institution"],
            department=kwargs["department"],
            presenters=kwargs["presenters"],
            project_guide=kwargs["project_guide"],
            keywords=["Computer Vision", "Pose Estimation"],
            template_style="academic_review",
            introduction_points=["Posture affects spine health."],
            introduction_role_points=["Camera-based landmark detection."],
            literature_review_rows=[
                PptLitReviewRow(
                    study="Bazarevsky et al. (2020)",
                    approach="BlazePose 33 landmarks",
                    key_findings="Real-time CPU detection",
                    gap_relevance="No posture classification",
                )
            ],
            existing_limitations=["Manual observation"],
            feedback_gaps=["No corrective feedback"],
            proposed_problem_statement="Analyze posture from uploaded media.",
            existing_system_points=["Manual observation"],
            proposed_system_points=["Automated MediaPipe + ML"],
            objectives=["Detect landmarks", "Classify posture"],
            scope_points=["Sitting and standing posture"],
            applications=[
                PptApplicationCard(title="Students", description="Study posture monitoring")
                for _ in range(5)
            ],
            hardware_requirements=["Webcam", "4 GB RAM"],
            software_requirements=["Python", "OpenCV", "MediaPipe"],
            dataset_primary_title="MultiPosture",
            dataset_primary_points=["13 participants, 4,800 frames"],
            dataset_secondary_title="Self-collected",
            dataset_secondary_points=["Webcam recordings"],
            dataset_note="Combined dataset evaluation.",
            preprocessing_points=["80/20 train-test split"],
            methodology_pipeline=["Input", "OpenCV", "MediaPipe", "ML", "Feedback"],
            methodology_steps=[
                MethodologyStepOut(
                    step="1. Input acquisition",
                    tool="Upload",
                    description="User uploads photo/video",
                )
            ],
            math_formula="theta = cos^-1((A-B).(C-B) / (||A-B|| ||C-B||))",
            math_points=["Joint angle calculation from 3D landmarks"],
            block_layer_1=["Input", "OpenCV", "MediaPipe"],
            block_layer_2=["Landmarks", "Angles", "Random Forest"],
            block_layer_3=["Risk Assessment", "Feedback", "Display"],
            flowchart=FlowchartSpecOut(
                title="System Flowchart",
                nodes=[
                    FlowchartNodeOut(id="n1", label="Start", kind="start"),
                    FlowchartNodeOut(id="n2", label="Upload", kind="process"),
                    FlowchartNodeOut(id="n3", label="Landmarks?", kind="decision"),
                    FlowchartNodeOut(id="n4", label="Result", kind="output"),
                    FlowchartNodeOut(id="n5", label="End", kind="end"),
                ],
                edges=[
                    FlowchartEdgeOut(source="n1", target="n2"),
                    FlowchartEdgeOut(source="n2", target="n3"),
                    FlowchartEdgeOut(source="n3", target="n4", label="Yes"),
                    FlowchartEdgeOut(source="n4", target="n5"),
                ],
            ),
            references=["[1] Ergonomic Posture Monitoring"],
            slide_count=17,
        )

    with patch("app.api.ai.generate_presentation_deck", side_effect=_mock_deck):
        res = client.post(
            "/ai/presentations/generate",
            headers={"Authorization": f"Bearer {token_a}"},
            data={
                "paper_ids": f'["{paper_id}"]',
                "template_style": "academic_review",
                "institution": "MIT Academy of Engineering",
            },
        )
    assert res.status_code == 200
    deck_id = res.json()["deck_id"]
    assert res.json()["slide_count"] == 17

    dl = client.get(
        f"/ai/presentations/{deck_id}/download",
        headers={"Authorization": f"Bearer {token_a}"},
    )
    assert dl.status_code == 200
    assert dl.content[:2] == b"PK"  # Valid .pptx ZIP archive

    client.delete(f"/papers/{paper_id}", headers={"Authorization": f"Bearer {token_a}"})


def test_database_url_normalization():
    from app.database.session import _normalize_database_url

    raw = "postgresql://postgres.abc:myPass@164_@aws-1-eu-west-1.pooler.supabase.com:5432/postgres"
    normalized = _normalize_database_url(raw)
    assert normalized == (
        "postgresql+psycopg://postgres.abc:myPass%40164_@aws-1-eu-west-1.pooler.supabase.com:5432/postgres"
    )

import json
import re
from typing import TYPE_CHECKING, Any, Dict, Iterator, List, Optional, Tuple
from fastapi import HTTPException, status

if TYPE_CHECKING:
    from langchain_google_genai import ChatGoogleGenerativeAI

from app.config import settings
from app.models.db_models import Paper
from app.models.schemas import (
    ChatVisualSpecOut,
    CitationOut,
    ComparisonResultOut,
    FlowchartEdgeOut,
    FlowchartNodeOut,
    FlowchartSpecOut,
    LiteratureReviewOut,
    MethodologyStepOut,
    PptApplicationCard,
    PptLitReviewRow,
    PptTemplateStyle,
    PresentationDeckOut,
    ResearchGapResultOut,
    StructuredSummaryOut,
    SummaryType,
)
from app.rag.pipeline import retrieve_relevant_context
from app.rag.vector_store import RetrievedChunk


def _get_llm(streaming: bool = False, temperature: float = 0.2) -> "ChatGoogleGenerativeAI":
    if not settings.GEMINI_API_KEY or settings.GEMINI_API_KEY == "your_gemini_api_key_here":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="GEMINI_API_KEY is not configured in backend/.env. Add a valid Gemini API key to use AI features.",
        )
    from langchain_google_genai import ChatGoogleGenerativeAI

    return ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=temperature,
        streaming=streaming,
    )


def _extract_text(content: Any, strip: bool = True) -> str:
    if isinstance(content, str):
        return content.strip() if strip else content
    if isinstance(content, list):
        parts: List[str] = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict) and item.get("text"):
                parts.append(str(item["text"]))
        joined = "".join(parts)
        return joined.strip() if strip else joined
    text = str(content or "")
    return text.strip() if strip else text


def _invoke_text(llm: "ChatGoogleGenerativeAI", msgs: List[Any]) -> str:
    try:
        response = llm.invoke(msgs)
        return _extract_text(response.content)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Gemini AI request failed: {exc}",
        ) from exc


def _extract_json_block(raw_text: str) -> Dict[str, Any]:
    cleaned = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, flags=re.IGNORECASE)
    if fence:
        cleaned = fence.group(1).strip()
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        end = cleaned.rfind("}")
        if start != -1 and end > start:
            try:
                return json.loads(cleaned[start : end + 1])
            except json.JSONDecodeError as exc:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"AI returned malformed JSON response: {exc}",
                ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI did not return valid structured JSON.",
        )


def _chunks_to_context(chunks: List[RetrievedChunk]) -> str:
    blocks = []
    for idx, ch in enumerate(chunks, start=1):
        blocks.append(
            f"[Source {idx}] Title: {ch.paper_title} | PaperID: {ch.document_id} | Page: {ch.page_number}\n"
            f"Excerpt: {ch.text}"
        )
    return "\n\n---\n\n".join(blocks)


def _chunks_to_citations(chunks: List[RetrievedChunk], limit: int = 5) -> List[CitationOut]:
    seen = set()
    citations: List[CitationOut] = []
    for ch in chunks:
        key = (ch.document_id, ch.page_number, ch.text[:80])
        if key in seen:
            continue
        seen.add(key)
        citations.append(
            CitationOut(
                paper_id=ch.document_id,
                paper_title=ch.paper_title,
                page_number=ch.page_number,
                excerpt=ch.text[:360].strip(),
                relevance_score=round(max(0.0, 1.0 - ch.distance), 3),
            )
        )
        if len(citations) >= limit:
            break
    return citations


def _papers_overview_block(papers: List[Paper] | None) -> str:
    if not papers:
        return ""
    blocks = []
    for p in papers:
        authors = ", ".join(json.loads(p.authors_json or "[]")) or "Unknown"
        blocks.append(
            f"Paper Title: {p.title} | Authors: {authors} | Year: {p.publication_year or 'n.d.'}\n"
            f"Abstract: {p.abstract or 'Not explicitly labeled'}\n"
            f"Opening Pages Excerpt (p. 1+): {p.full_text_excerpt[:2200]}"
        )
    return "\n\n---\n\n".join(blocks)


def _build_chat_messages(
    question: str,
    chunks: List[RetrievedChunk],
    history: List[Tuple[str, str]],
    papers: List[Paper] | None = None,
) -> List[Any]:
    from langchain_core.messages import HumanMessage, SystemMessage

    overview = _papers_overview_block(papers)
    context = _chunks_to_context(chunks)
    system_prompt = (
        "You are LiteraMind AI, an intelligent academic research assistant. "
        "Answer the user's question clearly, thoroughly, and accurately using the provided paper metadata, "
        "opening-page excerpts, and retrieved PDF excerpts.\n"
        "Rules:\n"
        "1. Ground your answer in the provided paper content and cite inline like [Paper Title, p. X] (use p. 1 when citing the abstract/opening excerpt).\n"
        "2. For broad questions (e.g., main objective, summary, what the paper is about, methodology, workflow/flowchart), "
        "synthesize a clear, structured explanation from the abstract, opening pages, and retrieved chunks.\n"
        "3. If the user asks for a flowchart or pipeline, present the step-by-step workflow described in the paper clearly (e.g., numbered steps or ASCII flow) based on the methodology text.\n"
        "4. ONLY start your response with 'INSUFFICIENT_INFO:' if the requested topic, fact, or question is genuinely absent from ALL provided paper abstracts and excerpts (for instance, an unrelated subject or external data not in the PDFs). Never fabricate citations, numbers, datasets, or findings."
    )

    msgs: List[Any] = [SystemMessage(content=system_prompt)]
    for role, text in history[-6:]:
        if role == "user":
            msgs.append(HumanMessage(content=text))
        else:
            msgs.append(SystemMessage(content=f"Previous assistant answer: {text[:800]}"))

    user_prompt = (
        (f"Selected Papers Overview:\n\n{overview}\n\n" if overview else "")
        + f"Retrieved Research Excerpts:\n\n{context}\n\n"
        + f"User Question: {question}"
    )
    msgs.append(HumanMessage(content=user_prompt))
    return msgs


def answer_question(
    user_id: str,
    question: str,
    paper_ids: List[str],
    history: List[Tuple[str, str]],
    papers: List[Paper] | None = None,
) -> Tuple[str, List[CitationOut], bool]:
    chunks = retrieve_relevant_context(user_id=user_id, query=question, paper_ids=paper_ids, top_k=10)
    if not chunks and not papers:
        return (
            "The available sources do not contain sufficient information because no indexed excerpts matched your selected papers.",
            [],
            True,
        )

    llm = _get_llm(streaming=False, temperature=0.2)
    msgs = _build_chat_messages(question, chunks, history, papers=papers)
    raw_content = _invoke_text(llm, msgs)

    insufficient = raw_content.startswith("INSUFFICIENT_INFO:")
    if insufficient:
        clean_content = raw_content.replace("INSUFFICIENT_INFO:", "", 1).strip()
        citations: List[CitationOut] = []
    else:
        clean_content = raw_content
        citations = _chunks_to_citations(chunks, limit=5)

    return clean_content, citations, insufficient


def stream_question_answer(
    user_id: str,
    question: str,
    paper_ids: List[str],
    history: List[Tuple[str, str]],
    papers: List[Paper] | None = None,
) -> Tuple[Iterator[str], List[RetrievedChunk]]:
    chunks = retrieve_relevant_context(user_id=user_id, query=question, paper_ids=paper_ids, top_k=10)
    if not chunks and not papers:
        def _empty_iter() -> Iterator[str]:
            yield "INSUFFICIENT_INFO: The available sources do not contain sufficient information for this query."
        return _empty_iter(), []

    llm = _get_llm(streaming=True, temperature=0.2)
    msgs = _build_chat_messages(question, chunks, history, papers=papers)

    def _token_iter() -> Iterator[str]:
        for chunk in llm.stream(msgs):
            piece = _extract_text(chunk.content, strip=False)
            if piece:
                yield piece

    return _token_iter(), chunks


def _gather_paper_evidence(user_id: str, paper: Paper, queries: List[str], top_k: int = 8) -> List[RetrievedChunk]:
    collected: Dict[str, RetrievedChunk] = {}
    for q in queries:
        for ch in retrieve_relevant_context(user_id, q, [paper.id], top_k=4):
            collected[ch.chunk_id] = ch
            if len(collected) >= top_k:
                break
        if len(collected) >= top_k:
            break
    return list(collected.values())


def _parse_visual_spec(data: Dict[str, Any]) -> ChatVisualSpecOut:
    pipeline = [str(x).strip() for x in data.get("methodology_pipeline", []) if str(x).strip()][:8]
    steps: List[MethodologyStepOut] = []
    for item in data.get("methodology_steps", []):
        if isinstance(item, dict):
            steps.append(
                MethodologyStepOut(
                    step=str(item.get("step", "")),
                    tool=str(item.get("tool", "")),
                    description=str(item.get("description", "")),
                )
            )

    fc_raw = data.get("flowchart")
    flowchart = None
    if isinstance(fc_raw, dict) and fc_raw.get("nodes"):
        nodes = []
        for n in fc_raw.get("nodes", []):
            if not isinstance(n, dict):
                continue
            kind = str(n.get("kind", "process")).lower()
            if kind not in ("start", "process", "decision", "output", "end"):
                kind = "process"
            nodes.append(
                FlowchartNodeOut(
                    id=str(n.get("id", f"n{len(nodes)+1}")),
                    label=str(n.get("label", "Step")),
                    kind=kind,  # type: ignore[arg-type]
                )
            )
        edges = []
        for e in fc_raw.get("edges", []):
            if isinstance(e, dict) and e.get("source") and e.get("target"):
                edges.append(
                    FlowchartEdgeOut(
                        source=str(e["source"]),
                        target=str(e["target"]),
                        label=str(e.get("label", "")),
                    )
                )
        flowchart = FlowchartSpecOut(
            title=str(fc_raw.get("title", "System Flowchart")),
            nodes=nodes,
            edges=edges,
        )

    return ChatVisualSpecOut(
        methodology_pipeline=pipeline,
        methodology_steps=steps,
        flowchart=flowchart,
    )


def should_attach_visual_spec(question: str) -> bool:
    q = question.lower()
    keywords = (
        "flowchart",
        "flow chart",
        "workflow",
        "methodology",
        "algorithm",
        "pipeline",
        "block diagram",
        "architecture",
        "diagram",
        "steps",
        "step by step",
        "step-by-step",
    )
    return any(k in q for k in keywords)


def generate_chat_visual_spec(
    user_id: str,
    question: str,
    papers: List[Paper],
) -> Optional[ChatVisualSpecOut]:
    from langchain_core.messages import HumanMessage

    paper_contexts = []
    for p in papers[:3]:
        chunks = _gather_paper_evidence(
            user_id,
            p,
            ["methodology proposed system algorithm pipeline workflow architecture steps"],
            top_k=6,
        )
        excerpts = _chunks_to_context(chunks) if chunks else p.full_text_excerpt[:2800]
        paper_contexts.append(
            f"Paper: {p.title}\nAbstract: {p.abstract}\nExcerpts:\n{excerpts}"
        )

    llm = _get_llm(streaming=False, temperature=0.2)
    prompt = (
        "Based strictly on the provided research paper content, build a structured visual representation "
        "for the user's request.\n"
        f"User Question: {question}\n\n"
        "Return valid JSON ONLY with this exact schema:\n"
        "{\n"
        '  "methodology_pipeline": ["Input", "Pre-processing", "Feature Extraction", "Model / Core Step", "Evaluation", "Output"],\n'
        '  "methodology_steps": [\n'
        '    {"step": "1. Input acquisition", "tool": "Tool/Dataset from paper", "description": "Short concise description"}\n'
        "  ],\n"
        '  "flowchart": {\n'
        '    "title": "System Flowchart",\n'
        '    "nodes": [\n'
        '      {"id": "n1", "label": "Start", "kind": "start"},\n'
        '      {"id": "n2", "label": "Data Input", "kind": "process"},\n'
        '      {"id": "n3", "label": "Pre-processing", "kind": "process"},\n'
        '      {"id": "n4", "label": "Valid Input?", "kind": "decision"},\n'
        '      {"id": "n5", "label": "Feature / Model Step", "kind": "process"},\n'
        '      {"id": "n6", "label": "Display Output", "kind": "output"},\n'
        '      {"id": "n7", "label": "End", "kind": "end"}\n'
        "    ],\n"
        '    "edges": [\n'
        '      {"source": "n1", "target": "n2", "label": ""},\n'
        '      {"source": "n2", "target": "n3", "label": ""},\n'
        '      {"source": "n3", "target": "n4", "label": ""},\n'
        '      {"source": "n4", "target": "n2", "label": "No -> retry"},\n'
        '      {"source": "n4", "target": "n5", "label": "Yes"},\n'
        '      {"source": "n5", "target": "n6", "label": ""},\n'
        '      {"source": "n6", "target": "n7", "label": ""}\n'
        "    ]\n"
        "  }\n"
        "}\n\n"
        + "\n\n---\n\n".join(paper_contexts)
    )
    try:
        raw = _invoke_text(llm, [HumanMessage(content=prompt)])
        data = _extract_json_block(raw)
        return _parse_visual_spec(data)
    except Exception:
        return None


def generate_summary(
    user_id: str,
    paper: Paper,
    summary_type: SummaryType,
) -> StructuredSummaryOut:
    from langchain_core.messages import HumanMessage

    focus_queries = [
        "research objective problem statement motivation",
        "proposed methodology architecture algorithm dataset",
        "experimental results accuracy evaluation limitations future work conclusion",
    ]
    chunks = _gather_paper_evidence(user_id, paper, focus_queries, top_k=10)
    context = _chunks_to_context(chunks) if chunks else paper.full_text_excerpt

    llm = _get_llm(streaming=False, temperature=0.2)
    prompt = (
        f"You are an academic research assistant. Produce a '{summary_type}' summary for the paper "
        f"titled '{paper.title}'.\n"
        "Use ONLY the provided paper abstract and retrieved excerpts. If a detail is not stated in the paper, "
        "write 'Not explicitly specified in the provided excerpts.'\n"
        "Also include a concise methodology pipeline (5-7 short stage labels), a step-by-step methodology table "
        "(Step, Tool/Technique, Description), and a system flowchart with Start, Process, Decision, Output, and End nodes.\n"
        "Return valid JSON ONLY (no markdown outside JSON) with keys:\n"
        '{\n'
        '  "overview": "...",\n'
        '  "research_objective": "...",\n'
        '  "problem_statement": "...",\n'
        '  "proposed_method": "...",\n'
        '  "dataset": "...",\n'
        '  "results": "...",\n'
        '  "limitations": "...",\n'
        '  "future_scope": "...",\n'
        '  "methodology_pipeline": ["Input", "Pre-processing", "Core Model", "Evaluation", "Output"],\n'
        '  "methodology_steps": [{"step": "1. ...", "tool": "...", "description": "..."}],\n'
        '  "flowchart": {\n'
        '    "title": "System Flowchart",\n'
        '    "nodes": [{"id": "n1", "label": "Start", "kind": "start"}],\n'
        '    "edges": [{"source": "n1", "target": "n2", "label": ""}]\n'
        "  }\n"
        '}\n\n'
        f"Abstract: {paper.abstract}\n\n"
        f"Excerpts:\n{context}"
    )

    raw = _invoke_text(llm, [HumanMessage(content=prompt)])
    data = _extract_json_block(raw)
    visual = _parse_visual_spec(data)

    return StructuredSummaryOut(
        paper_id=paper.id,
        paper_title=paper.title,
        summary_type=summary_type,
        overview=str(data.get("overview", "")),
        research_objective=str(data.get("research_objective", "Not specified.")),
        problem_statement=str(data.get("problem_statement", "Not specified.")),
        proposed_method=str(data.get("proposed_method", "Not specified.")),
        dataset=str(data.get("dataset", "Not specified.")),
        results=str(data.get("results", "Not specified.")),
        limitations=str(data.get("limitations", "Not specified.")),
        future_scope=str(data.get("future_scope", "Not specified.")),
        methodology_pipeline=visual.methodology_pipeline,
        methodology_steps=visual.methodology_steps,
        flowchart=visual.flowchart,
        citations=_chunks_to_citations(chunks, limit=5),
    )


def generate_comparison(user_id: str, papers: List[Paper]) -> ComparisonResultOut:
    from langchain_core.messages import HumanMessage

    paper_contexts = []
    for p in papers:
        chunks = _gather_paper_evidence(
            user_id,
            p,
            [
                "objective methodology algorithm model architecture",
                "dataset evaluation metrics findings results limitations future work",
            ],
            top_k=6,
        )
        excerpt_text = _chunks_to_context(chunks) if chunks else p.full_text_excerpt[:3000]
        paper_contexts.append(
            f"=== PAPER ===\n"
            f"paper_id: {p.id}\n"
            f"paper_title: {p.title}\n"
            f"authors: {json.loads(p.authors_json)}\n"
            f"publication_year: {p.publication_year}\n"
            f"abstract: {p.abstract}\n"
            f"excerpts:\n{excerpt_text}\n"
        )

    llm = _get_llm(streaming=False, temperature=0.2)
    prompt = (
        "Compare the following academic papers strictly based on the provided metadata and excerpts.\n"
        "Never invent facts or citations.\n"
        "Return valid JSON ONLY with this exact schema:\n"
        "{\n"
        '  "papers": [\n'
        "    {\n"
        '      "paper_id": "exact paper_id",\n'
        '      "research_objective": "...",\n'
        '      "methodology": "...",\n'
        '      "dataset": "...",\n'
        '      "algorithms_used": "...",\n'
        '      "evaluation_metrics": "...",\n'
        '      "key_findings": "...",\n'
        '      "limitations": "...",\n'
        '      "future_scope": "..."\n'
        "    }\n"
        "  ],\n"
        '  "summary": {\n'
        '    "similarities": ["..."],\n'
        '    "differences": ["..."],\n'
        '    "strengths": ["..."],\n'
        '    "weaknesses": ["..."],\n'
        '    "common_themes": ["..."],\n'
        '    "narrative": "2-3 sentence synthesis"\n'
        "  }\n"
        "}\n\n"
        + "\n\n".join(paper_contexts)
    )

    raw = _invoke_text(llm, [HumanMessage(content=prompt)])
    data = _extract_json_block(raw)

    by_id = {item.get("paper_id"): item for item in data.get("papers", []) if isinstance(item, dict)}
    rows = []
    for p in papers:
        item = by_id.get(p.id, {})
        rows.append(
            {
                "paper_id": p.id,
                "paper_title": p.title,
                "authors": json.loads(p.authors_json),
                "publication_year": p.publication_year,
                "research_objective": str(item.get("research_objective", "Not specified.")),
                "methodology": str(item.get("methodology", "Not specified.")),
                "dataset": str(item.get("dataset", "Not specified.")),
                "algorithms_used": str(item.get("algorithms_used", "Not specified.")),
                "evaluation_metrics": str(item.get("evaluation_metrics", "Not specified.")),
                "key_findings": str(item.get("key_findings", "Not specified.")),
                "limitations": str(item.get("limitations", "Not specified.")),
                "future_scope": str(item.get("future_scope", "Not specified.")),
            }
        )

    summary_raw = data.get("summary", {})
    return ComparisonResultOut(
        papers=rows,
        summary={
            "similarities": [str(x) for x in summary_raw.get("similarities", [])],
            "differences": [str(x) for x in summary_raw.get("differences", [])],
            "strengths": [str(x) for x in summary_raw.get("strengths", [])],
            "weaknesses": [str(x) for x in summary_raw.get("weaknesses", [])],
            "common_themes": [str(x) for x in summary_raw.get("common_themes", [])],
            "narrative": str(summary_raw.get("narrative", "")),
        },
    )


def generate_literature_review(
    user_id: str,
    papers: List[Paper],
    topic: str | None = None,
) -> LiteratureReviewOut:
    from langchain_core.messages import HumanMessage

    sources_text = []
    verified_refs: List[str] = []
    for idx, p in enumerate(papers, start=1):
        authors = json.loads(p.authors_json)
        author_str = ", ".join(authors) if authors else "Unknown Authors"
        year_str = str(p.publication_year) if p.publication_year else "n.d."
        verified_refs.append(f"[{idx}] {author_str} ({year_str}). {p.title}.")

        chunks = _gather_paper_evidence(
            user_id,
            p,
            ["introduction motivation methodology", "results findings limitations conclusion"],
            top_k=6,
        )
        excerpts = _chunks_to_context(chunks) if chunks else p.full_text_excerpt[:2800]
        sources_text.append(
            f"[{idx}] Title: {p.title} | Authors: {author_str} | Year: {year_str}\n"
            f"Abstract: {p.abstract}\nExcerpts:\n{excerpts}"
        )

    llm = _get_llm(streaming=False, temperature=0.25)
    topic_line = f"Focus Topic: {topic}\n" if topic else ""
    prompt = (
        "Write an academic literature review synthesizing ONLY the provided papers.\n"
        "CRITICAL RULES:\n"
        "- Never invent citations, authors, publication years, datasets, or findings.\n"
        "- Use in-text citations matching the numbered papers provided (e.g., [1], [2]).\n"
        "- Return valid JSON ONLY with keys:\n"
        '{\n'
        '  "title": "...",\n'
        '  "introduction": "...",\n'
        '  "background": "...",\n'
        '  "literature_review": "...",\n'
        '  "comparative_analysis": "...",\n'
        '  "research_trends": "...",\n'
        '  "research_gaps": "...",\n'
        '  "conclusion": "..."\n'
        '}\n\n'
        f"{topic_line}"
        f"Verified Papers:\n\n" + "\n\n---\n\n".join(sources_text)
    )

    raw = _invoke_text(llm, [HumanMessage(content=prompt)])
    data = _extract_json_block(raw)

    return LiteratureReviewOut(
        title=str(data.get("title", topic or "Literature Review")),
        introduction=str(data.get("introduction", "")),
        background=str(data.get("background", "")),
        literature_review=str(data.get("literature_review", "")),
        comparative_analysis=str(data.get("comparative_analysis", "")),
        research_trends=str(data.get("research_trends", "")),
        research_gaps=str(data.get("research_gaps", "")),
        conclusion=str(data.get("conclusion", "")),
        references=verified_refs,
    )


def analyze_research_gaps(user_id: str, papers: List[Paper]) -> ResearchGapResultOut:
    from langchain_core.messages import HumanMessage

    sources_text = []
    for p in papers:
        chunks = _gather_paper_evidence(
            user_id,
            p,
            ["limitations challenges future work open problems", "methodology dataset results"],
            top_k=6,
        )
        excerpts = _chunks_to_context(chunks) if chunks else p.full_text_excerpt[:2800]
        sources_text.append(
            f"Paper Title: {p.title} ({p.publication_year or 'n.d.'})\n"
            f"Abstract: {p.abstract}\nExcerpts:\n{excerpts}"
        )

    llm = _get_llm(streaming=False, temperature=0.25)
    prompt = (
        "Analyze the uploaded research papers to identify potential research gaps.\n"
        "Every item must cite supporting paper titles from the provided list ONLY.\n"
        "Return valid JSON ONLY with this structure:\n"
        "{\n"
        '  "commonly_studied_topics": ["..."],\n'
        '  "underexplored_areas": [{"title": "...", "description": "...", "supporting_papers": ["Exact Paper Title"], "suggested_direction": "..."}],\n'
        '  "limitations_across_papers": [{"title": "...", "description": "...", "supporting_papers": ["Exact Paper Title"], "suggested_direction": "..."}],\n'
        '  "conflicting_findings": [{"title": "...", "description": "...", "supporting_papers": ["Exact Paper Title"], "suggested_direction": "..."}],\n'
        '  "future_directions": [{"title": "...", "description": "...", "supporting_papers": ["Exact Paper Title"], "suggested_direction": "..."}]\n'
        "}\n\n"
        + "\n\n---\n\n".join(sources_text)
    )

    raw = _invoke_text(llm, [HumanMessage(content=prompt)])
    data = _extract_json_block(raw)

    def _parse_items(key: str) -> List[Dict[str, Any]]:
        items = data.get(key, [])
        parsed = []
        for item in items:
            if not isinstance(item, dict):
                continue
            parsed.append(
                {
                    "title": str(item.get("title", "Research Gap")),
                    "description": str(item.get("description", "")),
                    "supporting_papers": [str(s) for s in item.get("supporting_papers", [])],
                    "suggested_direction": str(item.get("suggested_direction", "")),
                }
            )
        return parsed

    return ResearchGapResultOut(
        hypothesis_notice=(
            "All research gaps and future directions below are AI-generated hypotheses derived from "
            "the uploaded corpus and require independent academic verification before publication."
        ),
        commonly_studied_topics=[str(t) for t in data.get("commonly_studied_topics", [])],
        underexplored_areas=_parse_items("underexplored_areas"),
        limitations_across_papers=_parse_items("limitations_across_papers"),
        conflicting_findings=_parse_items("conflicting_findings"),
        future_directions=_parse_items("future_directions"),
    )


def generate_presentation_deck(
    user_id: str,
    papers: List[Paper],
    deck_id: str,
    template_style: PptTemplateStyle = "academic_review",
    subtitle: str = "RESEARCH REVIEW PRESENTATION",
    institution: str = "Academic Institution",
    department: str = "Department of Computer Science & Engineering",
    presenters: str = "Research Team",
    project_guide: str = "Faculty Advisor",
    custom_title: Optional[str] = None,
) -> PresentationDeckOut:
    from langchain_core.messages import HumanMessage

    paper_contexts = []
    verified_refs: List[str] = []
    all_keywords: List[str] = []
    for idx, p in enumerate(papers, start=1):
        authors = json.loads(p.authors_json or "[]")
        author_str = ", ".join(authors) if authors else "Authors not extracted"
        year_str = str(p.publication_year) if p.publication_year else "n.d."
        verified_refs.append(f"{author_str}, \"{p.title},\" {year_str}.")
        for kw in json.loads(p.keywords_json or "[]"):
            if kw not in all_keywords:
                all_keywords.append(kw)

        chunks = _gather_paper_evidence(
            user_id,
            p,
            [
                "introduction problem statement objectives applications",
                "dataset preprocessing split methodology algorithm equations",
                "architecture block diagram flowchart results limitations references",
            ],
            top_k=7,
        )
        excerpts = _chunks_to_context(chunks) if chunks else p.full_text_excerpt[:3000]
        paper_contexts.append(
            f"[{idx}] Title: {p.title} | Authors: {author_str} | Year: {year_str}\n"
            f"Abstract: {p.abstract}\nExcerpts:\n{excerpts}"
        )

    llm = _get_llm(streaming=False, temperature=0.25)
    prompt = (
        "Generate a structured 17-slide academic review presentation deck strictly grounded in the provided research papers.\n"
        "Never invent datasets, metrics, equations, or references not present in the papers.\n"
        "Return valid JSON ONLY matching this exact schema:\n"
        "{\n"
        '  "title": "Concise presentation title",\n'
        '  "keywords": ["Keyword 1", "Keyword 2", "Keyword 3"],\n'
        '  "introduction_points": ["3-4 concise points on context & motivation"],\n'
        '  "introduction_role_points": ["3 concise points on role of the proposed approach"],\n'
        '  "literature_review_rows": [\n'
        '    {"study": "Author/Title (Year)", "approach": "...", "key_findings": "...", "gap_relevance": "..."}\n'
        "  ],\n"
        '  "existing_limitations": ["2-3 limitations of existing systems"],\n'
        '  "feedback_gaps": ["2-3 gaps identified in current solutions"],\n'
        '  "proposed_problem_statement": "1-2 sentence problem statement",\n'
        '  "existing_system_points": ["4-5 short bullets"],\n'
        '  "proposed_system_points": ["4-5 short bullets"],\n'
        '  "objectives": ["3-4 numbered objectives"],\n'
        '  "scope_points": ["4-5 scope bullets"],\n'
        '  "applications": [\n'
        '    {"title": "Domain", "description": "Short 1-line use case"}\n'
        "  ],\n"
        '  "hardware_requirements": ["3-4 hardware items"],\n'
        '  "software_requirements": ["4-6 libraries/tools mentioned in the papers"],\n'
        '  "dataset_primary_title": "Primary Dataset",\n'
        '  "dataset_primary_points": ["3-4 points from the paper"],\n'
        '  "dataset_secondary_title": "Evaluation / Secondary Data",\n'
        '  "dataset_secondary_points": ["3-4 points"],\n'
        '  "dataset_note": "1-sentence summary of data usage",\n'
        '  "preprocessing_points": ["4-5 bullets covering preprocessing, labeling, train/test split"],\n'
        '  "methodology_pipeline": ["Input", "Pre-processing", "Feature Extraction", "Core Model", "Evaluation", "Output"],\n'
        '  "methodology_steps": [\n'
        '    {"step": "1. ...", "tool": "...", "description": "..."}\n'
        "  ],\n"
        '  "math_formula": "Key equation or objective function from paper (plain Unicode symbols)",\n'
        '  "math_points": ["3-5 bullets explaining variables and metrics"],\n'
        '  "block_layer_1": ["Input Layer Step 1", "Step 2", "Step 3"],\n'
        '  "block_layer_2": ["Model Layer Step 1", "Step 2", "Step 3"],\n'
        '  "block_layer_3": ["Output Layer Step 1", "Step 2", "Step 3"],\n'
        '  "flowchart": {\n'
        '    "title": "System Flowchart",\n'
        '    "nodes": [\n'
        '      {"id": "n1", "label": "Start", "kind": "start"},\n'
        '      {"id": "n2", "label": "Input Data", "kind": "process"},\n'
        '      {"id": "n3", "label": "Pre-process", "kind": "process"},\n'
        '      {"id": "n4", "label": "Core Processing", "kind": "process"},\n'
        '      {"id": "n5", "label": "Valid Output?", "kind": "decision"},\n'
        '      {"id": "n6", "label": "Model Inference", "kind": "process"},\n'
        '      {"id": "n7", "label": "Evaluation", "kind": "process"},\n'
        '      {"id": "n8", "label": "Pass Threshold?", "kind": "decision"},\n'
        '      {"id": "n9", "label": "Display Result", "kind": "output"},\n'
        '      {"id": "n10", "label": "End", "kind": "end"}\n'
        "    ],\n"
        '    "edges": [\n'
        '      {"source": "n1", "target": "n2", "label": ""},\n'
        '      {"source": "n2", "target": "n3", "label": ""},\n'
        '      {"source": "n3", "target": "n4", "label": ""},\n'
        '      {"source": "n4", "target": "n5", "label": ""},\n'
        '      {"source": "n5", "target": "n6", "label": "Yes"},\n'
        '      {"source": "n6", "target": "n7", "label": ""},\n'
        '      {"source": "n7", "target": "n8", "label": ""},\n'
        '      {"source": "n8", "target": "n9", "label": "Yes"},\n'
        '      {"source": "n9", "target": "n10", "label": ""}\n'
        "    ]\n"
        "  }\n"
        "}\n\n"
        + "\n\n---\n\n".join(paper_contexts)
    )

    raw = _invoke_text(llm, [HumanMessage(content=prompt)])
    data = _extract_json_block(raw)
    visual = _parse_visual_spec(data)

    lit_rows = [
        PptLitReviewRow(
            study=str(r.get("study", "")),
            approach=str(r.get("approach", "")),
            key_findings=str(r.get("key_findings", "")),
            gap_relevance=str(r.get("gap_relevance", "")),
        )
        for r in data.get("literature_review_rows", [])
        if isinstance(r, dict)
    ]
    if not lit_rows:
        lit_rows = [
            PptLitReviewRow(
                study=p.title[:60],
                approach="See uploaded paper",
                key_findings=(p.abstract or "")[:100],
                gap_relevance="Source study",
            )
            for p in papers[:4]
        ]

    apps = [
        PptApplicationCard(
            title=str(a.get("title", "Application")),
            description=str(a.get("description", "")),
        )
        for a in data.get("applications", [])
        if isinstance(a, dict)
    ]
    while len(apps) < 5:
        apps.append(PptApplicationCard(title=f"Domain {len(apps)+1}", description="Research application"))

    flowchart = visual.flowchart or FlowchartSpecOut(
        title="System Flowchart",
        nodes=[
            FlowchartNodeOut(id="n1", label="Start", kind="start"),
            FlowchartNodeOut(id="n2", label="Input Acquisition", kind="process"),
            FlowchartNodeOut(id="n3", label="Pre-processing", kind="process"),
            FlowchartNodeOut(id="n4", label="Model Processing", kind="process"),
            FlowchartNodeOut(id="n5", label="Display Result", kind="output"),
            FlowchartNodeOut(id="n6", label="End", kind="end"),
        ],
        edges=[
            FlowchartEdgeOut(source="n1", target="n2"),
            FlowchartEdgeOut(source="n2", target="n3"),
            FlowchartEdgeOut(source="n3", target="n4"),
            FlowchartEdgeOut(source="n4", target="n5"),
            FlowchartEdgeOut(source="n5", target="n6"),
        ],
    )

    return PresentationDeckOut(
        deck_id=deck_id,
        title=custom_title.strip() if custom_title and custom_title.strip() else str(data.get("title", papers[0].title)),
        subtitle=subtitle,
        institution=institution,
        department=department,
        presenters=presenters,
        project_guide=project_guide,
        keywords=[str(k) for k in data.get("keywords", [])] or all_keywords[:5] or ["AI Research"],
        template_style=template_style,
        introduction_points=[str(x) for x in data.get("introduction_points", [])],
        introduction_role_points=[str(x) for x in data.get("introduction_role_points", [])],
        literature_review_rows=lit_rows,
        existing_limitations=[str(x) for x in data.get("existing_limitations", [])],
        feedback_gaps=[str(x) for x in data.get("feedback_gaps", [])],
        proposed_problem_statement=str(data.get("proposed_problem_statement", "")),
        existing_system_points=[str(x) for x in data.get("existing_system_points", [])],
        proposed_system_points=[str(x) for x in data.get("proposed_system_points", [])],
        objectives=[str(x) for x in data.get("objectives", [])],
        scope_points=[str(x) for x in data.get("scope_points", [])],
        applications=apps[:5],
        hardware_requirements=[str(x) for x in data.get("hardware_requirements", [])],
        software_requirements=[str(x) for x in data.get("software_requirements", [])],
        dataset_primary_title=str(data.get("dataset_primary_title", "Primary Dataset")),
        dataset_primary_points=[str(x) for x in data.get("dataset_primary_points", [])],
        dataset_secondary_title=str(data.get("dataset_secondary_title", "Evaluation Dataset")),
        dataset_secondary_points=[str(x) for x in data.get("dataset_secondary_points", [])],
        dataset_note=str(data.get("dataset_note", "Datasets used strictly as reported in the uploaded papers.")),
        preprocessing_points=[str(x) for x in data.get("preprocessing_points", [])],
        methodology_pipeline=visual.methodology_pipeline,
        methodology_steps=visual.methodology_steps,
        math_formula=str(data.get("math_formula", "Not explicitly specified")),
        math_points=[str(x) for x in data.get("math_points", [])],
        block_layer_1=[str(x) for x in data.get("block_layer_1", ["Input", "Pre-processing", "Feature Extraction"])],
        block_layer_2=[str(x) for x in data.get("block_layer_2", ["Model Training", "Inference", "Evaluation"])],
        block_layer_3=[str(x) for x in data.get("block_layer_3", ["Analysis", "Visualization", "Output"])],
        flowchart=flowchart,
        references=verified_refs,
        slide_count=17,
    )

from datetime import datetime
from typing import Any, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class UserOut(BaseModel):
    id: str
    email: str
    full_name: str
    auth_provider: str
    created_at: Optional[datetime] = None


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class PaperOut(BaseModel):
    id: str
    user_id: str
    filename: str
    title: str
    authors: List[str]
    publication_year: Optional[int] = None
    abstract: str
    keywords: List[str]
    page_count: int
    chunk_count: int
    file_size_bytes: int
    status: str
    error_message: Optional[str] = None
    project_name: Optional[str] = None
    uploaded_at: datetime


class FailedUploadItem(BaseModel):
    filename: str
    reason: str


class UploadResponse(BaseModel):
    papers: List[PaperOut]
    failed: List[FailedUploadItem]


class CitationOut(BaseModel):
    paper_id: str
    paper_title: str
    page_number: int
    excerpt: str
    relevance_score: Optional[float] = None


class FlowchartNodeOut(BaseModel):
    id: str
    label: str
    kind: Literal["start", "process", "decision", "output", "end"] = "process"


class FlowchartEdgeOut(BaseModel):
    source: str
    target: str
    label: str = ""


class FlowchartSpecOut(BaseModel):
    title: str = "System Flowchart"
    nodes: List[FlowchartNodeOut] = []
    edges: List[FlowchartEdgeOut] = []


class MethodologyStepOut(BaseModel):
    step: str
    tool: str
    description: str


class ChatVisualSpecOut(BaseModel):
    methodology_pipeline: List[str] = []
    methodology_steps: List[MethodologyStepOut] = []
    flowchart: Optional[FlowchartSpecOut] = None


class ChatMessageOut(BaseModel):
    id: str
    role: Literal["user", "assistant"]
    content: str
    citations: List[CitationOut] = []
    visual_spec: Optional[ChatVisualSpecOut] = None
    insufficient_info: bool = False
    created_at: datetime


class ChatSessionOut(BaseModel):
    id: str
    title: str
    paper_ids: List[str]
    messages: List[ChatMessageOut]
    created_at: datetime
    updated_at: datetime


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=4000)
    paper_ids: List[str] = Field(min_length=1)
    session_id: Optional[str] = None


class ChatResponse(BaseModel):
    session_id: str
    message: ChatMessageOut


SummaryType = Literal[
    "quick",
    "detailed",
    "abstract",
    "methodology",
    "results",
    "conclusion",
]


class SummarizeRequest(BaseModel):
    paper_id: str
    summary_type: SummaryType = "quick"


class StructuredSummaryOut(BaseModel):
    paper_id: str
    paper_title: str
    summary_type: SummaryType
    overview: str
    research_objective: str
    problem_statement: str
    proposed_method: str
    dataset: str
    results: str
    limitations: str
    future_scope: str
    methodology_pipeline: List[str] = []
    methodology_steps: List[MethodologyStepOut] = []
    flowchart: Optional[FlowchartSpecOut] = None
    citations: List[CitationOut] = []


class CompareRequest(BaseModel):
    paper_ids: List[str] = Field(min_length=2, max_length=5)


class PaperComparisonRow(BaseModel):
    paper_id: str
    paper_title: str
    authors: List[str]
    publication_year: Optional[int] = None
    research_objective: str
    methodology: str
    dataset: str
    algorithms_used: str
    evaluation_metrics: str
    key_findings: str
    limitations: str
    future_scope: str


class ComparisonSummaryOut(BaseModel):
    similarities: List[str]
    differences: List[str]
    strengths: List[str]
    weaknesses: List[str]
    common_themes: List[str]
    narrative: str


class ComparisonResultOut(BaseModel):
    papers: List[PaperComparisonRow]
    summary: ComparisonSummaryOut


class LiteratureReviewRequest(BaseModel):
    paper_ids: List[str] = Field(min_length=1)
    topic: Optional[str] = None


class LiteratureReviewOut(BaseModel):
    title: str
    introduction: str
    background: str
    literature_review: str
    comparative_analysis: str
    research_trends: str
    research_gaps: str
    conclusion: str
    references: List[str]


class ResearchGapRequest(BaseModel):
    paper_ids: List[str] = Field(min_length=1)


class ResearchGapItemOut(BaseModel):
    title: str
    description: str
    supporting_papers: List[str]
    suggested_direction: str


class ResearchGapResultOut(BaseModel):
    hypothesis_notice: str
    commonly_studied_topics: List[str]
    underexplored_areas: List[ResearchGapItemOut]
    limitations_across_papers: List[ResearchGapItemOut]
    conflicting_findings: List[ResearchGapItemOut]
    future_directions: List[ResearchGapItemOut]


ReportType = Literal["summary", "comparison", "literature_review", "research_gap"]


class ReportGenerateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    report_type: ReportType
    paper_ids: List[str] = []
    content: Any


class ReportOut(BaseModel):
    id: str
    user_id: str
    title: str
    report_type: ReportType
    paper_ids: List[str]
    created_at: datetime


PptTemplateStyle = Literal["academic_review", "modern_indigo", "custom"]


class PptLitReviewRow(BaseModel):
    study: str
    approach: str
    key_findings: str
    gap_relevance: str


class PptApplicationCard(BaseModel):
    title: str
    description: str


class PresentationDeckOut(BaseModel):
    deck_id: str
    title: str
    subtitle: str
    institution: str
    department: str
    presenters: str
    project_guide: str
    keywords: List[str]
    template_style: PptTemplateStyle
    introduction_points: List[str]
    introduction_role_points: List[str]
    literature_review_rows: List[PptLitReviewRow]
    existing_limitations: List[str]
    feedback_gaps: List[str]
    proposed_problem_statement: str
    existing_system_points: List[str]
    proposed_system_points: List[str]
    objectives: List[str]
    scope_points: List[str]
    applications: List[PptApplicationCard]
    hardware_requirements: List[str]
    software_requirements: List[str]
    dataset_primary_title: str
    dataset_primary_points: List[str]
    dataset_secondary_title: str
    dataset_secondary_points: List[str]
    dataset_note: str
    preprocessing_points: List[str]
    methodology_pipeline: List[str]
    methodology_steps: List[MethodologyStepOut]
    math_formula: str
    math_points: List[str]
    block_layer_1: List[str]
    block_layer_2: List[str]
    block_layer_3: List[str]
    flowchart: FlowchartSpecOut
    references: List[str]
    slide_count: int = 17

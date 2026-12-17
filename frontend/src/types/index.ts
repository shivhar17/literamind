export interface User {
  id: string;
  email: string;
  full_name: string;
  auth_provider: 'local' | 'firebase';
  created_at?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type PaperStatus = 'processing' | 'ready' | 'failed';

export interface Paper {
  id: string;
  user_id: string;
  filename: string;
  title: string;
  authors: string[];
  publication_year: number | null;
  abstract: string;
  keywords: string[];
  page_count: number;
  chunk_count: number;
  file_size_bytes: number;
  status: PaperStatus;
  error_message?: string | null;
  project_name?: string | null;
  uploaded_at: string;
}

export interface Citation {
  paper_id: string;
  paper_title: string;
  page_number: number;
  excerpt: string;
  relevance_score?: number;
}

export interface FlowchartNode {
  id: string;
  label: string;
  kind: 'start' | 'process' | 'decision' | 'output' | 'end';
}

export interface FlowchartEdge {
  source: string;
  target: string;
  label: string;
}

export interface FlowchartSpec {
  title: string;
  nodes: FlowchartNode[];
  edges: FlowchartEdge[];
}

export interface MethodologyStep {
  step: string;
  tool: string;
  description: string;
}

export interface ChatVisualSpec {
  methodology_pipeline: string[];
  methodology_steps: MethodologyStep[];
  flowchart?: FlowchartSpec | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: Citation[];
  visual_spec?: ChatVisualSpec | null;
  insufficient_info?: boolean;
  created_at: string;
}

export interface ChatSession {
  id: string;
  title: string;
  paper_ids: string[];
  messages: ChatMessage[];
  created_at: string;
  updated_at: string;
}

export type SummaryType =
  | 'quick'
  | 'detailed'
  | 'abstract'
  | 'methodology'
  | 'results'
  | 'conclusion';

export interface StructuredSummary {
  paper_id: string;
  paper_title: string;
  summary_type: SummaryType;
  overview: string;
  research_objective: string;
  problem_statement: string;
  proposed_method: string;
  dataset: string;
  results: string;
  limitations: string;
  future_scope: string;
  methodology_pipeline?: string[];
  methodology_steps?: MethodologyStep[];
  flowchart?: FlowchartSpec | null;
  citations: Citation[];
}

export interface PaperComparisonRow {
  paper_id: string;
  paper_title: string;
  authors: string[];
  publication_year: number | null;
  research_objective: string;
  methodology: string;
  dataset: string;
  algorithms_used: string;
  evaluation_metrics: string;
  key_findings: string;
  limitations: string;
  future_scope: string;
}

export interface ComparisonResult {
  papers: PaperComparisonRow[];
  summary: {
    similarities: string[];
    differences: string[];
    strengths: string[];
    weaknesses: string[];
    common_themes: string[];
    narrative: string;
  };
}

export interface LiteratureReviewResult {
  title: string;
  introduction: string;
  background: string;
  literature_review: string;
  comparative_analysis: string;
  research_trends: string;
  research_gaps: string;
  conclusion: string;
  references: string[];
}

export interface ResearchGapItem {
  title: string;
  description: string;
  supporting_papers: string[];
  suggested_direction: string;
}

export interface ResearchGapResult {
  hypothesis_notice: string;
  commonly_studied_topics: string[];
  underexplored_areas: ResearchGapItem[];
  limitations_across_papers: ResearchGapItem[];
  conflicting_findings: ResearchGapItem[];
  future_directions: ResearchGapItem[];
}

export type ReportType = 'summary' | 'comparison' | 'literature_review' | 'research_gap';

export interface ReportRecord {
  id: string;
  user_id: string;
  title: string;
  report_type: ReportType;
  paper_ids: string[];
  created_at: string;
}

export interface DashboardOverview {
  stats: {
    total_papers: number;
    total_sessions: number;
    reports_generated: number;
    active_projects: number;
  };
  recent_projects: {
    name: string;
    paper_count: number;
    last_updated: string;
  }[];
  recent_papers: Paper[];
  activity_series: {
    label: string;
    papers: number;
    queries: number;
    reports: number;
  }[];
}

export type PptTemplateStyle = 'academic_review' | 'modern_indigo' | 'custom';

export interface PresentationDeck {
  deck_id: string;
  title: string;
  subtitle: string;
  institution: string;
  department: string;
  presenters: string;
  project_guide: string;
  keywords: string[];
  template_style: PptTemplateStyle;
  introduction_points: string[];
  introduction_role_points: string[];
  literature_review_rows: {
    study: string;
    approach: string;
    key_findings: string;
    gap_relevance: string;
  }[];
  existing_limitations: string[];
  feedback_gaps: string[];
  proposed_problem_statement: string;
  existing_system_points: string[];
  proposed_system_points: string[];
  objectives: string[];
  scope_points: string[];
  applications: { title: string; description: string }[];
  hardware_requirements: string[];
  software_requirements: string[];
  dataset_primary_title: string;
  dataset_primary_points: string[];
  dataset_secondary_title: string;
  dataset_secondary_points: string[];
  dataset_note: string;
  preprocessing_points: string[];
  methodology_pipeline: string[];
  methodology_steps: MethodologyStep[];
  math_formula: string;
  math_points: string[];
  block_layer_1: string[];
  block_layer_2: string[];
  block_layer_3: string[];
  flowchart: FlowchartSpec;
  references: string[];
  slide_count: number;
}

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, Download, Loader2, Sparkles } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { MethodologyVisuals } from '../components/MethodologyVisuals';
import { PaperSelector } from '../components/PaperSelector';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { Paper, StructuredSummary, SummaryType } from '../types';

const SUMMARY_MODES: { value: SummaryType; label: string; desc: string }[] = [
  { value: 'quick', label: 'Quick Summary', desc: 'Concise executive overview' },
  { value: 'detailed', label: 'Detailed Summary', desc: 'Deep technical breakdown' },
  { value: 'abstract', label: 'Abstract Summary', desc: 'Core thesis & framing' },
  { value: 'methodology', label: 'Methodology Summary', desc: 'Architecture & pipeline' },
  { value: 'results', label: 'Results Summary', desc: 'Metrics & empirical outcomes' },
  { value: 'conclusion', label: 'Conclusion Summary', desc: 'Takeaways & future outlook' },
];

export function SummarizerPage() {
  useDocumentTitle('AI Paper Summarizer');
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [summaryType, setSummaryType] = useState<SummaryType>('quick');
  const [summary, setSummary] = useState<StructuredSummary | null>(null);
  const [generating, setGenerating] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api
      .listPapers()
      .then((list) => {
        setPapers(list);
        const paramId = searchParams.get('paperId');
        if (paramId && list.some((p) => p.id === paramId && p.status === 'ready')) {
          setSelectedIds([paramId]);
        } else {
          const first = list.find((p) => p.status === 'ready');
          if (first) setSelectedIds([first.id]);
        }
      })
      .catch((err) => {
        showToast('Failed to load papers', err?.message || 'Unknown error', 'error');
      });
  }, [searchParams, showToast]);

  const handleGenerate = async () => {
    if (selectedIds.length === 0) {
      showToast('Select a paper', 'Choose an indexed paper to summarize.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.summarizePaper({
        paper_id: selectedIds[0],
        summary_type: summaryType,
      });
      setSummary(res);
      showToast('Summary generated', 'Structured academic breakdown ready.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Summarization failed.';
      showToast('Error', msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const formatPlainText = (s: StructuredSummary) =>
    [
      `# ${s.paper_title} (${s.summary_type.toUpperCase()} SUMMARY)`,
      '',
      `Overview:\n${s.overview}`,
      `\nResearch Objective:\n${s.research_objective}`,
      `\nProblem Statement:\n${s.problem_statement}`,
      `\nProposed Method:\n${s.proposed_method}`,
      `\nDataset:\n${s.dataset}`,
      `\nResults:\n${s.results}`,
      `\nLimitations:\n${s.limitations}`,
      `\nFuture Scope:\n${s.future_scope}`,
    ].join('\n');

  const handleCopy = async () => {
    if (!summary) return;
    await navigator.clipboard.writeText(formatPlainText(summary));
    showToast('Copied to clipboard', 'Summary text copied.', 'success');
  };

  const handleExportPdf = async () => {
    if (!summary) return;
    setExporting(true);
    try {
      const record = await api.generateReport({
        title: `${summary.paper_title} — ${summary.summary_type} Summary`,
        report_type: 'summary',
        paper_ids: [summary.paper_id],
        content: summary,
      });
      await api.downloadReport(record.id, `${summary.paper_title}-summary.pdf`);
      showToast('PDF downloaded', 'Academic summary report saved.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not export PDF.';
      showToast('Export failed', msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const sections = summary
    ? [
        { label: 'Research Objective', body: summary.research_objective },
        { label: 'Problem Statement', body: summary.problem_statement },
        { label: 'Proposed Method', body: summary.proposed_method },
        { label: 'Dataset', body: summary.dataset },
        { label: 'Results', body: summary.results },
        { label: 'Limitations', body: summary.limitations },
        { label: 'Future Scope', body: summary.future_scope },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">AI Paper Summarizer</h1>
        <p className="mt-1 text-sm text-slate-500">
          Generate structured academic summaries tailored to your reading goal.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-4">
          <PaperSelector
            papers={papers}
            selectedIds={selectedIds}
            onChange={setSelectedIds}
            mode="single"
            title="Select Paper"
          />

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">Summary Focus</h3>
            <div className="mt-3 space-y-2">
              {SUMMARY_MODES.map((mode) => (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => setSummaryType(mode.value)}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    summaryType === mode.value
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200/80 hover:bg-slate-50'
                  }`}
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{mode.label}</p>
                    <p className="text-[11px] text-slate-500">{mode.desc}</p>
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || selectedIds.length === 0}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Summary...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate Summary
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-8">
          {generating ? (
            <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6">
              <Skeleton className="h-7 w-2/3" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : !summary ? (
            <EmptyState
              icon={Sparkles}
              title="No summary generated yet"
              description="Select a paper and summary mode on the left, then click Generate Summary to create a structured breakdown."
            />
          ) : (
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 uppercase">
                    {summary.summary_type} summary
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-slate-900">{summary.paper_title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>
                  <button
                    type="button"
                    disabled={exporting}
                    onClick={handleExportPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {exporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Export PDF
                  </button>
                </div>
              </div>

              <div className="mt-5 rounded-xl bg-slate-50/80 p-4 text-sm leading-relaxed text-slate-700">
                {summary.overview}
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {sections.map((sec) => (
                  <div
                    key={sec.label}
                    className="rounded-xl border border-slate-200/70 bg-white p-4"
                  >
                    <h3 className="text-xs font-semibold tracking-wide text-indigo-700 uppercase">
                      {sec.label}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">{sec.body}</p>
                  </div>
                ))}
              </div>

              <MethodologyVisuals
                pipeline={summary.methodology_pipeline}
                steps={summary.methodology_steps}
                flowchart={summary.flowchart}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

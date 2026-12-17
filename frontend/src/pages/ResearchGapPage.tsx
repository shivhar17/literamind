import { useEffect, useState } from 'react';
import { AlertCircle, Download, Lightbulb, Loader2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PaperSelector } from '../components/PaperSelector';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { Paper, ResearchGapItem, ResearchGapResult } from '../types';

export function ResearchGapPage() {
  useDocumentTitle('Research Gap Analysis');
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [result, setResult] = useState<ResearchGapResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api
      .listPapers()
      .then((list) => {
        setPapers(list);
        const ready = list.filter((p) => p.status === 'ready').map((p) => p.id);
        setSelectedIds(ready);
      })
      .catch((err) => {
        showToast('Failed to load papers', err?.message || 'Unknown error', 'error');
      });
  }, [showToast]);

  const handleAnalyze = async () => {
    if (selectedIds.length === 0) {
      showToast('Select papers', 'Choose at least one indexed paper to analyze.', 'error');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.analyzeResearchGaps({ paper_ids: selectedIds });
      setResult(res);
      showToast('Gap analysis complete', 'Potential research directions identified.', 'success');
    } catch (err) {
      showToast('Analysis failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleExportPdf = async () => {
    if (!result) return;
    setExporting(true);
    try {
      const record = await api.generateReport({
        title: `Research Gap Analysis (${selectedIds.length} Papers)`,
        report_type: 'research_gap',
        paper_ids: selectedIds,
        content: result,
      });
      await api.downloadReport(record.id, 'LiteraMind-Research-Gaps.pdf');
      showToast('PDF downloaded', 'Research gap report exported.', 'success');
    } catch (err) {
      showToast('Export failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setExporting(false);
    }
  };

  const renderGroup = (heading: string, items: ResearchGapItem[]) => (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900">{heading}</h3>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">No notable items identified across selected papers.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {items.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700">
                  AI-Generated Hypothesis · Verify
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.description}</p>
              {item.suggested_direction && (
                <p className="mt-2 text-xs font-medium text-indigo-700">
                  Suggested Direction: {item.suggested_direction}
                </p>
              )}
              {item.supporting_papers.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {item.supporting_papers.map((ref, rIdx) => (
                    <span
                      key={rIdx}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600"
                    >
                      Ref: {ref}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Research Gap Analysis
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Discover underexplored areas, cross-paper limitations, and potential future work.
          </p>
        </div>

        {result && (
          <button
            type="button"
            disabled={exporting}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export Gap Report PDF
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          <PaperSelector
            papers={papers}
            selectedIds={selectedIds}
            onChange={setSelectedIds}
            mode="multiple"
            title="Corpus to Analyze"
          />

          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing || selectedIds.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Research Gaps...
              </>
            ) : (
              <>
                <Lightbulb className="h-4 w-4" />
                Identify Research Gaps
              </>
            )}
          </button>
        </div>

        <div className="space-y-5 lg:col-span-8">
          {analyzing ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          ) : !result ? (
            <EmptyState
              icon={Lightbulb}
              title="Uncover open research opportunities"
              description="Select papers from your library to inspect common topics, shared limitations, conflicting results, and AI-hypothesized directions."
            />
          ) : (
            <>
              <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold">AI-Generated Hypotheses Notice</p>
                  <p className="mt-0.5">{result.hypothesis_notice}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900">Commonly Studied Topics</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {result.commonly_studied_topics.map((topic) => (
                    <span
                      key={topic}
                      className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1 text-xs font-medium text-indigo-700"
                    >
                      {topic}
                    </span>
                  ))}
                </div>
              </div>

              {renderGroup('Underexplored Areas', result.underexplored_areas)}
              {renderGroup('Limitations Across Papers', result.limitations_across_papers)}
              {renderGroup('Conflicting Findings', result.conflicting_findings)}
              {renderGroup('Potential Future Research Directions', result.future_directions)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

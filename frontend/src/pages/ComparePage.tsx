import { useEffect, useState } from 'react';
import { Download, GitCompareArrows, Loader2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PaperSelector } from '../components/PaperSelector';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { ComparisonResult, Paper } from '../types';

export function ComparePage() {
  useDocumentTitle('Compare Papers');
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    api
      .listPapers()
      .then((list) => {
        setPapers(list);
        const ready = list.filter((p) => p.status === 'ready').slice(0, 2);
        if (ready.length >= 2) {
          setSelectedIds(ready.map((p) => p.id));
        }
      })
      .catch((err) => {
        showToast('Error loading papers', err?.message || 'Unknown error', 'error');
      });
  }, [showToast]);

  const handleCompare = async () => {
    if (selectedIds.length < 2 || selectedIds.length > 5) {
      showToast('Select 2–5 papers', 'Choose between 2 and 5 indexed papers to compare.', 'error');
      return;
    }
    setComparing(true);
    try {
      const res = await api.comparePapers({ paper_ids: selectedIds });
      setResult(res);
      showToast('Comparison complete', 'Cross-paper comparison matrix generated.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Comparison failed.';
      showToast('Comparison error', msg, 'error');
    } finally {
      setComparing(false);
    }
  };

  const handleExportPdf = async () => {
    if (!result) return;
    setExporting(true);
    try {
      const record = await api.generateReport({
        title: `Comparative Analysis (${result.papers.length} Papers)`,
        report_type: 'comparison',
        paper_ids: selectedIds,
        content: result,
      });
      await api.downloadReport(record.id, 'LiteraMind-Paper-Comparison.pdf');
      showToast('PDF downloaded', 'Comparison report exported.', 'success');
    } catch (err) {
      showToast('Export failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setExporting(false);
    }
  };

  const comparisonFields: { label: string; getValue: (p: ComparisonResult['papers'][0]) => string }[] = [
    { label: 'Authors', getValue: (p) => (p.authors.length ? p.authors.join(', ') : '—') },
    { label: 'Publication Year', getValue: (p) => (p.publication_year ? String(p.publication_year) : '—') },
    { label: 'Research Objective', getValue: (p) => p.research_objective },
    { label: 'Methodology', getValue: (p) => p.methodology },
    { label: 'Dataset', getValue: (p) => p.dataset },
    { label: 'Algorithms Used', getValue: (p) => p.algorithms_used },
    { label: 'Evaluation Metrics', getValue: (p) => p.evaluation_metrics },
    { label: 'Key Findings', getValue: (p) => p.key_findings },
    { label: 'Limitations', getValue: (p) => p.limitations },
    { label: 'Future Scope', getValue: (p) => p.future_scope },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Research Paper Comparison
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Compare 2 to 5 papers side-by-side across methodology, datasets, metrics, and findings.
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
            Export Comparison PDF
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
            minSelect={2}
            maxSelect={5}
            title="Select 2–5 Papers"
          />

          <button
            type="button"
            onClick={handleCompare}
            disabled={comparing || selectedIds.length < 2}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {comparing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Comparing {selectedIds.length} Papers...
              </>
            ) : (
              <>
                <GitCompareArrows className="h-4 w-4" />
                Compare Selected ({selectedIds.length})
              </>
            )}
          </button>
        </div>

        <div className="space-y-6 lg:col-span-8">
          {comparing ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton className="h-7 w-1/2" />
              <Skeleton className="h-56 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          ) : !result ? (
            <EmptyState
              icon={GitCompareArrows}
              title="Ready to compare papers"
              description="Choose 2 to 5 indexed papers on the left to generate a structured comparison table and AI synthesis."
            />
          ) : (
            <>
              {/* Comparison Table */}
              <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="border-b border-slate-100 bg-slate-50/80">
                      <tr>
                        <th className="w-40 px-4 py-3.5 font-semibold text-slate-500">Attribute</th>
                        {result.papers.map((p) => (
                          <th key={p.paper_id} className="px-4 py-3.5 font-semibold text-slate-900">
                            {p.paper_title}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {comparisonFields.map((row) => (
                        <tr key={row.label} className="align-top">
                          <td className="bg-slate-50/40 px-4 py-3 font-semibold text-slate-700">
                            {row.label}
                          </td>
                          {result.papers.map((p) => (
                            <td
                              key={`${row.label}-${p.paper_id}`}
                              className="px-4 py-3 leading-relaxed text-slate-600"
                            >
                              {row.getValue(p)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* AI Comparison Summary */}
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
                <h2 className="text-base font-bold text-slate-900">AI Comparison Synthesis</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {result.summary.narrative}
                </p>

                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {[
                    { title: 'Similarities', items: result.summary.similarities, color: 'text-indigo-700' },
                    { title: 'Differences', items: result.summary.differences, color: 'text-violet-700' },
                    { title: 'Strengths', items: result.summary.strengths, color: 'text-emerald-700' },
                    { title: 'Weaknesses', items: result.summary.weaknesses, color: 'text-rose-700' },
                  ].map((group) => (
                    <div
                      key={group.title}
                      className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-4"
                    >
                      <h3 className={`text-xs font-semibold uppercase ${group.color}`}>
                        {group.title}
                      </h3>
                      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {group.items.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-slate-200/70 bg-slate-50/60 p-4">
                  <h3 className="text-xs font-semibold text-slate-700 uppercase">
                    Common Research Themes
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {result.summary.common_themes.map((theme) => (
                      <span
                        key={theme}
                        className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700"
                      >
                        {theme}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { BookOpenCheck, Download, Loader2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PaperSelector } from '../components/PaperSelector';
import { Skeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { LiteratureReviewResult, Paper } from '../types';

export function LiteratureReviewPage() {
  useDocumentTitle('Literature Review Generator');
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [topic, setTopic] = useState('');
  const [review, setReview] = useState<LiteratureReviewResult | null>(null);
  const [generating, setGenerating] = useState(false);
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

  const handleGenerate = async () => {
    if (selectedIds.length === 0) {
      showToast('Select papers', 'Choose at least one indexed paper.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await api.generateLiteratureReview({
        paper_ids: selectedIds,
        topic: topic.trim() || undefined,
      });
      setReview(res);
      showToast('Literature review ready', 'Structured review with references generated.', 'success');
    } catch (err) {
      showToast('Generation failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleExportPdf = async () => {
    if (!review) return;
    setExporting(true);
    try {
      const record = await api.generateReport({
        title: review.title,
        report_type: 'literature_review',
        paper_ids: selectedIds,
        content: review,
      });
      await api.downloadReport(record.id, 'LiteraMind-Literature-Review.pdf');
      showToast('PDF downloaded', 'Literature review exported to PDF.', 'success');
    } catch (err) {
      showToast('Export failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setExporting(false);
    }
  };

  const chapters = review
    ? [
        { title: '1. Introduction', text: review.introduction },
        { title: '2. Background', text: review.background },
        { title: '3. Literature Review', text: review.literature_review },
        { title: '4. Comparative Analysis', text: review.comparative_analysis },
        { title: '5. Research Trends', text: review.research_trends },
        { title: '6. Research Gaps', text: review.research_gaps },
        { title: '7. Conclusion', text: review.conclusion },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Literature Review Generator
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Synthesize multiple papers into an academic review with source-backed in-text citations.
          </p>
        </div>

        {review && (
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
            Export to PDF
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
            title="Source Papers"
          />

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <label className="block text-xs font-semibold text-slate-700">
              Review Focus / Topic (Optional)
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Parameter-Efficient Fine-Tuning in LLMs"
              className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || selectedIds.length === 0}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Drafting Literature Review...
                </>
              ) : (
                <>
                  <BookOpenCheck className="h-4 w-4" />
                  Generate Review
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-8">
          {generating ? (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-7">
              <Skeleton className="h-8 w-3/4" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : !review ? (
            <EmptyState
              icon={BookOpenCheck}
              title="No literature review generated yet"
              description="Select the source papers you want to synthesize and click Generate Review. LiteraMind strictly cites only real metadata and verified excerpts."
            />
          ) : (
            <article className="space-y-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
              <header className="border-b border-slate-100 pb-5">
                <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
                  Academic Literature Review
                </p>
                <h2 className="font-editorial mt-2 text-2xl font-semibold text-slate-900 sm:text-3xl">
                  {review.title}
                </h2>
              </header>

              <div className="space-y-6">
                {chapters.map((sec) => (
                  <section key={sec.title}>
                    <h3 className="text-base font-bold text-slate-900">{sec.title}</h3>
                    <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">
                      {sec.text}
                    </p>
                  </section>
                ))}

                <section className="border-t border-slate-100 pt-5">
                  <h3 className="text-base font-bold text-slate-900">8. References</h3>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-slate-600">
                    {review.references.map((ref, idx) => (
                      <li key={idx}>{ref}</li>
                    ))}
                  </ol>
                </section>
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}

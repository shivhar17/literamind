import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { TableRowsSkeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { ReportRecord } from '../types';

const TYPE_LABELS: Record<ReportRecord['report_type'], string> = {
  summary: 'Paper Summary',
  comparison: 'Comparison Report',
  literature_review: 'Literature Review',
  research_gap: 'Research Gap Report',
};

export function ReportsPage() {
  useDocumentTitle('PDF Reports');
  const { showToast } = useToast();

  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    api
      .listReports()
      .then(setReports)
      .catch((err) => {
        showToast('Failed to load reports', err?.message || 'Error', 'error');
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleDownload = async (report: ReportRecord) => {
    setDownloadingId(report.id);
    try {
      await api.downloadReport(report.id, `${report.title}.pdf`);
      showToast('Download started', `${report.title}.pdf`, 'success');
    } catch (err) {
      showToast('Download failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Generated PDF Reports</h1>
        <p className="mt-1 text-sm text-slate-500">
          Access and re-download your formatted academic summaries, comparisons, literature
          reviews, and gap analyses.
        </p>
      </div>

      {loading ? (
        <TableRowsSkeleton rows={4} />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileSpreadsheet}
          title="No PDF reports generated yet"
          description="Export a PDF from the Paper Summarizer, Compare Papers, Literature Review, or Research Gap pages to see it archived here."
        />
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">{rep.title}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                    {TYPE_LABELS[rep.report_type]}
                  </span>
                  <span>· {rep.paper_ids.length} paper(s)</span>
                  <span>· {new Date(rep.created_at).toLocaleString()}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={downloadingId === rep.id}
                onClick={() => handleDownload(rep)}
                className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 sm:self-center"
              >
                {downloadingId === rep.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-indigo-600" />
                )}
                Download PDF
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

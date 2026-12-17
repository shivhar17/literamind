import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  ExternalLink,
  FileText,
  Filter,
  Search,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { PdfDropzone } from '../components/PdfDropzone';
import { TableRowsSkeleton } from '../components/Skeleton';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { Paper } from '../types';

export function LibraryPage() {
  useDocumentTitle('Research Library');
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPapers = useCallback(async () => {
    try {
      const list = await api.listPapers();
      setPapers(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch papers.';
      showToast('Error loading library', msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadPapers();
  }, [loadPapers]);

  const handleUpload = async (files: File[], projectName?: string) => {
    setUploading(true);
    try {
      const result = await api.uploadPapers(files, projectName);
      if (result.papers.length > 0) {
        showToast(
          'Papers indexed',
          `Successfully processed ${result.papers.length} research paper${
            result.papers.length > 1 ? 's' : ''
          }.`,
          'success'
        );
      }
      if (result.failed.length > 0) {
        showToast(
          'Some files skipped',
          result.failed.map((f) => `${f.filename}: ${f.reason}`).join('; '),
          'error'
        );
      }
      await loadPapers();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      showToast('Upload error', msg, 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (paper: Paper) => {
    setDeletingId(paper.id);
    try {
      await api.deletePaper(paper.id);
      setPapers((prev) => prev.filter((p) => p.id !== paper.id));
      showToast('Paper removed', `"${paper.title}" deleted from library and vector index.`, 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not delete paper.';
      showToast('Delete failed', msg, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const years = useMemo(() => {
    const set = new Set<number>();
    papers.forEach((p) => {
      if (p.publication_year) set.add(p.publication_year);
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [papers]);

  const filteredPapers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return papers.filter((p) => {
      if (yearFilter !== 'all' && String(p.publication_year) !== yearFilter) {
        return false;
      }
      if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.filename.toLowerCase().includes(q) ||
        p.abstract.toLowerCase().includes(q) ||
        p.authors.some((a) => a.toLowerCase().includes(q)) ||
        p.keywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [papers, search, yearFilter, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Research Library</h1>
        <p className="mt-1 text-sm text-slate-500">
          Upload multiple PDF papers, inspect extracted metadata, and manage your semantic index.
        </p>
      </div>

      <PdfDropzone onUpload={handleUpload} uploading={uploading} />

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, author, keyword, or abstract..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <Calendar className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-8 pl-8 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="all">All Years</option>
              {years.map((y) => (
                <option key={y} value={String(y)}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <Filter className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-8 pl-8 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:bg-white focus:outline-none"
            >
              <option value="all">All Status</option>
              <option value="ready">Indexed</option>
              <option value="processing">Processing</option>
              <option value="failed">Failed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Paper List */}
      {loading ? (
        <TableRowsSkeleton rows={5} />
      ) : filteredPapers.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={papers.length === 0 ? 'Your library is empty' : 'No matching papers'}
          description={
            papers.length === 0
              ? 'Drag and drop research PDFs above to extract metadata and index them for AI search.'
              : 'Try adjusting your search keywords or filter criteria.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Paper &amp; Metadata</th>
                  <th className="px-4 py-3.5">Year</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Uploaded</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPapers.map((paper) => (
                  <tr key={paper.id} className="transition hover:bg-slate-50/60">
                    <td className="max-w-md px-5 py-4">
                      <Link
                        to={`/library/${paper.id}`}
                        className="font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {paper.title}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {paper.authors.length > 0 ? paper.authors.join(', ') : paper.filename}
                      </p>
                      {paper.keywords.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {paper.keywords.slice(0, 4).map((kw) => (
                            <span
                              key={kw}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {paper.publication_year ?? '—'}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={paper.status} />
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-500">
                      {new Date(paper.uploaded_at).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          to={`/library/${paper.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Details
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                        <button
                          type="button"
                          disabled={deletingId === paper.id}
                          onClick={() => handleDelete(paper)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          aria-label={`Delete ${paper.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

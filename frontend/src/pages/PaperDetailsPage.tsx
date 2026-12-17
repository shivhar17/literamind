import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  FileText,
  Layers,
  MessageSquareText,
  Sparkles,
  Tag,
  Users,
} from 'lucide-react';
import { Skeleton } from '../components/Skeleton';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { Paper } from '../types';

export function PaperDetailsPage() {
  const { paperId } = useParams<{ paperId: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [paper, setPaper] = useState<Paper | null>(null);
  const [loading, setLoading] = useState(true);

  useDocumentTitle(paper?.title || 'Paper Details');

  useEffect(() => {
    if (!paperId) return;
    let active = true;
    api
      .getPaper(paperId)
      .then((res) => {
        if (active) setPaper(res);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Unable to load paper.';
        showToast('Paper not found', msg, 'error');
        navigate('/library');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paperId, navigate, showToast]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-32" />
        <div className="rounded-2xl border border-slate-200 bg-white p-7 space-y-4">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (!paper) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/library"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Research Library
        </Link>

        <div className="flex items-center gap-2.5">
          <Link
            to={`/chat?paperId=${paper.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquareText className="h-4 w-4 text-indigo-600" />
            Chat with Paper
          </Link>
          <Link
            to={`/summarizer?paperId=${paper.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Sparkles className="h-4 w-4" />
            Summarize Paper
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={paper.status} />
          {paper.project_name && (
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {paper.project_name}
            </span>
          )}
          <span className="text-xs text-slate-400">
            Uploaded {new Date(paper.uploaded_at).toLocaleString()}
          </span>
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{paper.title}</h1>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Users className="h-3.5 w-3.5" />
              Authors
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-900">
              {paper.authors.length > 0 ? paper.authors.join(', ') : 'Not extracted'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="h-3.5 w-3.5" />
              Publication Year
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-900">
              {paper.publication_year ?? 'Unknown'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <FileText className="h-3.5 w-3.5" />
              Pages &amp; File
            </div>
            <p className="mt-1 truncate text-xs font-semibold text-slate-900">
              {paper.page_count} pages · {(paper.file_size_bytes / (1024 * 1024)).toFixed(2)} MB
            </p>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Layers className="h-3.5 w-3.5" />
              Vector Chunks
            </div>
            <p className="mt-1 text-xs font-semibold text-slate-900">
              {paper.chunk_count} indexed chunks
            </p>
          </div>
        </div>

        <div className="mt-7">
          <h2 className="text-sm font-semibold text-slate-900">Abstract</h2>
          <p className="mt-2 rounded-xl border border-slate-100 bg-slate-50/60 p-4 text-sm leading-relaxed text-slate-700">
            {paper.abstract || 'No abstract was automatically detected in this PDF.'}
          </p>
        </div>

        <div className="mt-6">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Tag className="h-4 w-4 text-indigo-600" />
            Keywords
          </div>
          {paper.keywords.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {paper.keywords.map((kw) => (
                <span
                  key={kw}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700"
                >
                  {kw}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">No explicit keywords extracted.</p>
          )}
        </div>
      </div>
    </div>
  );
}

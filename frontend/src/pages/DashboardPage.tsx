import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  GitCompareArrows,
  MessageSquareText,
  Presentation,
  UploadCloud,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CardSkeleton, TableRowsSkeleton } from '../components/Skeleton';
import { EmptyState } from '../components/EmptyState';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { DashboardOverview } from '../types';

export function DashboardPage() {
  useDocumentTitle('Dashboard');
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getDashboardOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Could not load dashboard metrics.';
        showToast('Failed to load dashboard', msg, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const statCards = [
    {
      label: 'Total Papers Uploaded',
      value: data?.stats.total_papers ?? 0,
      icon: FileText,
      accent: 'bg-indigo-50 text-indigo-600',
    },
    {
      label: 'Total Research Sessions',
      value: data?.stats.total_sessions ?? 0,
      icon: MessageSquareText,
      accent: 'bg-violet-50 text-violet-600',
    },
    {
      label: 'Reports Generated',
      value: data?.stats.reports_generated ?? 0,
      icon: FileSpreadsheet,
      accent: 'bg-sky-50 text-sky-600',
    },
    {
      label: 'Active Projects',
      value: data?.stats.active_projects ?? 0,
      icon: FolderKanban,
      accent: 'bg-emerald-50 text-emerald-600',
    },
  ];

  const quickActions = [
    {
      title: 'Upload New Papers',
      description: 'Add PDFs and index them into ChromaDB',
      to: '/library',
      icon: UploadCloud,
    },
    {
      title: 'Start AI Chat',
      description: 'Ask citation-grounded questions across papers',
      to: '/chat',
      icon: MessageSquareText,
    },
    {
      title: 'Compare Research Papers',
      description: 'Analyze 2–5 methodologies side by side',
      to: '/compare',
      icon: GitCompareArrows,
    },
    {
      title: 'Generate Literature Review',
      description: 'Draft structured reviews with references',
      to: '/literature-review',
      icon: BookOpenCheck,
    },
    {
      title: 'Create Research PPT',
      description: 'Build a 17-slide review deck from PDFs',
      to: '/presentations',
      icon: Presentation,
    },
  ];

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Welcome back, {user?.full_name?.split(' ')[0] || 'Researcher'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Overview of your uploaded literature, AI chat sessions, and academic reports.
          </p>
        </div>
        <Link
          to="/library"
          className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
        >
          <UploadCloud className="h-4 w-4" />
          Upload Papers
        </Link>
      </div>

      {/* Statistics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)
          : statCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">{card.label}</span>
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                    {card.value}
                  </p>
                </div>
              );
            })}
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>
        <div className="mt-3 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <Link
                key={action.title}
                to={action.to}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition hover:border-indigo-200 hover:shadow-md hover:shadow-slate-900/5"
              >
                <div>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition group-hover:bg-indigo-50 group-hover:text-indigo-600">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-slate-900">{action.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {action.description}
                  </p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-indigo-600">
                  Open
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Activity Chart & Recent Projects */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Research Activity</h2>
              <p className="text-xs text-slate-500">
                Papers indexed, AI chat turns, and reports over recent periods
              </p>
            </div>
          </div>

          <div className="mt-5 h-64 w-full">
            {loading ? (
              <div className="h-full w-full animate-pulse rounded-xl bg-slate-100" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data?.activity_series ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="papers" name="Papers" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="queries" name="Chat Queries" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="reports" name="Reports" fill="#0EA5E9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Research Projects</h2>
            <Link to="/library" className="text-xs font-medium text-indigo-600 hover:underline">
              View library
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {loading ? (
              <TableRowsSkeleton rows={3} />
            ) : (data?.recent_projects.length ?? 0) === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
                <p className="text-xs text-slate-500">
                  Assign a project label when uploading PDFs to organize studies by topic.
                </p>
              </div>
            ) : (
              data?.recent_projects.map((proj) => (
                <div
                  key={proj.name}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{proj.name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Updated {new Date(proj.last_updated).toLocaleDateString()}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                    {proj.paper_count} paper{proj.paper_count === 1 ? '' : 's'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recently Uploaded Papers */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recently Uploaded Papers</h2>
          <Link to="/library" className="text-xs font-medium text-indigo-600 hover:underline">
            Manage all papers
          </Link>
        </div>

        {loading ? (
          <TableRowsSkeleton rows={4} />
        ) : (data?.recent_papers.length ?? 0) === 0 ? (
          <EmptyState
            icon={FileText}
            title="No research papers yet"
            description="Upload your first PDF research paper to start asking questions, generating summaries, and building literature reviews."
            action={
              <Link
                to="/library"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
              >
                <UploadCloud className="h-4 w-4" />
                Go to Research Library
              </Link>
            }
          />
        ) : (
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white shadow-xs">
            {data?.recent_papers.map((paper) => (
              <Link
                key={paper.id}
                to={`/library/${paper.id}`}
                className="flex flex-col justify-between gap-3 px-5 py-4 transition hover:bg-slate-50/70 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{paper.title}</p>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {paper.authors.length > 0 ? paper.authors.join(', ') : paper.filename}
                    {paper.publication_year ? ` · ${paper.publication_year}` : ''} ·{' '}
                    {paper.page_count} pages
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={paper.status} />
                  <span className="text-xs text-slate-400">
                    {new Date(paper.uploaded_at).toLocaleDateString()}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

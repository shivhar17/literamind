import { Check, FileText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Paper } from '../types';

interface PaperSelectorProps {
  papers: Paper[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  mode?: 'single' | 'multiple';
  minSelect?: number;
  maxSelect?: number;
  title?: string;
}

export function PaperSelector({
  papers,
  selectedIds,
  onChange,
  mode = 'multiple',
  maxSelect,
  title = 'Select Research Papers',
}: PaperSelectorProps) {
  const [query, setQuery] = useState('');

  const readyPapers = useMemo(
    () => papers.filter((p) => p.status === 'ready'),
    [papers]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return readyPapers;
    return readyPapers.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.filename.toLowerCase().includes(q) ||
        p.authors.some((a) => a.toLowerCase().includes(q))
    );
  }, [readyPapers, query]);

  const toggle = (id: string) => {
    if (mode === 'single') {
      onChange([id]);
      return;
    }
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter((x) => x !== id));
    } else {
      if (maxSelect && selectedIds.length >= maxSelect) return;
      onChange([...selectedIds, id]);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">
            {mode === 'single'
              ? 'Choose one indexed paper'
              : `${selectedIds.length} selected${maxSelect ? ` (max ${maxSelect})` : ''}`}
          </p>
        </div>

        {mode === 'multiple' && !maxSelect && readyPapers.length > 0 && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onChange(readyPapers.map((p) => p.id))}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
            >
              Select all
            </button>
            <span className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-xs font-medium text-slate-500 hover:text-slate-700"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter indexed papers..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-1.5 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
        />
      </div>

      <div className="mt-3 max-h-60 space-y-1.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            No indexed papers available. Upload PDFs in Research Library first.
          </p>
        ) : (
          filtered.map((paper) => {
            const active = selectedIds.includes(paper.id);
            const disabled =
              !active && mode === 'multiple' && Boolean(maxSelect && selectedIds.length >= maxSelect);
            return (
              <button
                key={paper.id}
                type="button"
                disabled={disabled}
                onClick={() => toggle(paper.id)}
                className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? 'border-indigo-500/60 bg-indigo-50/70'
                    : 'border-slate-200/70 bg-white hover:border-slate-300 hover:bg-slate-50'
                } ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                <div
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                    mode === 'single' ? 'rounded-full' : 'rounded-md'
                  } border ${
                    active
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {active && <Check className="h-3 w-3" strokeWidth={3} />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-900">{paper.title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-500">
                    <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                    {paper.authors.length > 0 ? paper.authors.slice(0, 2).join(', ') : paper.filename}
                    {paper.publication_year ? ` · ${paper.publication_year}` : ''}
                  </p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

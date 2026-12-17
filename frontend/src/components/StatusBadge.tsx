import { CheckCircle2, Clock3, XCircle } from 'lucide-react';
import type { PaperStatus } from '../types';

export function StatusBadge({ status }: { status: PaperStatus }) {
  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/15 ring-inset">
        <CheckCircle2 className="h-3.5 w-3.5" />
        Indexed
      </span>
    );
  }
  if (status === 'processing') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-600/15 ring-inset">
        <Clock3 className="h-3.5 w-3.5 animate-spin" />
        Processing
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-rose-600/15 ring-inset">
      <XCircle className="h-3.5 w-3.5" />
      Failed
    </span>
  );
}

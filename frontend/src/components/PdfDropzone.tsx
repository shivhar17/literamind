import React, { useRef, useState } from 'react';
import { FileText, Loader2, UploadCloud, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';

interface PdfDropzoneProps {
  onUpload: (files: File[], projectName?: string) => Promise<void>;
  uploading?: boolean;
  compact?: boolean;
}

const MAX_FILE_SIZE_MB = 25;

export function PdfDropzone({ onUpload, uploading = false, compact = false }: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [projectName, setProjectName] = useState('');
  const { showToast } = useToast();

  const validateAndAdd = (incoming: FileList | null) => {
    if (!incoming) return;
    const valid: File[] = [];
    Array.from(incoming).forEach((file) => {
      const isPdf =
        file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      if (!isPdf) {
        showToast('Invalid file type', `${file.name} is not a PDF file.`, 'error');
        return;
      }
      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        showToast(
          'File too large',
          `${file.name} exceeds the ${MAX_FILE_SIZE_MB} MB limit.`,
          'error'
        );
        return;
      }
      valid.push(file);
    });

    if (valid.length > 0) {
      setSelectedFiles((prev) => {
        const existingNames = new Set(prev.map((f) => `${f.name}-${f.size}`));
        const deduped = valid.filter((f) => !existingNames.has(`${f.name}-${f.size}`));
        return [...prev, ...deduped];
      });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    validateAndAdd(e.dataTransfer.files);
  };

  const handleUploadSubmit = async () => {
    if (selectedFiles.length === 0 || uploading) return;
    await onUpload(selectedFiles, projectName);
    setSelectedFiles([]);
    setProjectName('');
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed transition ${
          compact ? 'px-4 py-6' : 'px-6 py-10'
        } ${
          dragActive
            ? 'border-indigo-500 bg-indigo-50/60'
            : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-indigo-50/25'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => validateAndAdd(e.target.files)}
        />
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <UploadCloud className="h-5 w-5" />
        </div>
        <p className="mt-3 text-sm font-medium text-slate-900">
          Drop research PDFs here, or{' '}
          <span className="text-indigo-600 underline-offset-2 hover:underline">
            browse files
          </span>
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports multi-file upload · PDF only · Up to {MAX_FILE_SIZE_MB} MB per paper
        </p>
      </div>

      {selectedFiles.length > 0 && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Optional research project label (e.g., RAG Survey 2026)"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={handleUploadSubmit}
              disabled={uploading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Indexing {selectedFiles.length} PDF{selectedFiles.length > 1 ? 's' : ''}...
                </>
              ) : (
                <>
                  Upload {selectedFiles.length} Paper{selectedFiles.length > 1 ? 's' : ''}
                </>
              )}
            </button>
          </div>

          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/50">
            {selectedFiles.map((file, idx) => (
              <li
                key={`${file.name}-${idx}`}
                className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span className="truncate font-medium text-slate-800">{file.name}</span>
                  <span className="shrink-0 text-slate-400">
                    ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() =>
                    setSelectedFiles((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                  }
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
                  aria-label={`Remove ${file.name}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Download, FileUp, Loader2, Presentation, Sparkles } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { MethodologyVisuals } from '../components/MethodologyVisuals';
import { PaperSelector } from '../components/PaperSelector';
import { Skeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api, downloadPresentationPptx, generatePresentationDeck } from '../services/api';
import type { Paper, PptTemplateStyle, PresentationDeck } from '../types';

export function PresentationPage() {
  useDocumentTitle('PPT Generator');
  const { user } = useAuth();
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [templateStyle, setTemplateStyle] = useState<PptTemplateStyle>('academic_review');
  const [customTitle, setCustomTitle] = useState('');
  const [subtitle, setSubtitle] = useState('RESEARCH REVIEW PRESENTATION · ACADEMIC YEAR 2025–26');
  const [institution, setInstitution] = useState('MIT Academy of Engineering');
  const [department, setDepartment] = useState('Department of Information Technology');
  const [presenters, setPresenters] = useState(user?.full_name || 'Research Team');
  const [projectGuide, setProjectGuide] = useState('Faculty Advisor');
  const [templateFile, setTemplateFile] = useState<File | null>(null);

  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    api
      .listPapers()
      .then((list) => {
        setPapers(list);
        const firstReady = list.find((p) => p.status === 'ready');
        if (firstReady) setSelectedIds([firstReady.id]);
      })
      .catch((err) => {
        showToast('Failed to load papers', err?.message || 'Error', 'error');
      });
  }, [showToast]);

  const handleGenerate = async () => {
    if (selectedIds.length === 0) {
      showToast('Select papers', 'Choose 1 to 5 indexed papers for your presentation.', 'error');
      return;
    }
    if (templateStyle === 'custom' && !templateFile) {
      showToast('Upload template', 'Please attach a .pptx template file or choose a built-in theme.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const res = await generatePresentationDeck({
        paperIds: selectedIds,
        templateStyle,
        subtitle,
        institution,
        department,
        presenters,
        projectGuide,
        customTitle,
        templateFile: templateStyle === 'custom' ? templateFile : null,
      });
      setDeck(res);
      showToast('Presentation ready', `Generated ${res.slide_count}-slide PowerPoint deck.`, 'success');
    } catch (err) {
      showToast('PPT generation failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async () => {
    if (!deck) return;
    setDownloading(true);
    try {
      await downloadPresentationPptx(deck.deck_id, `${deck.title}.pptx`);
      showToast('Download started', 'PowerPoint (.pptx) saved.', 'success');
    } catch (err) {
      showToast('Download failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Research Paper to PPT Generator
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Turn uploaded papers into a 17-slide academic presentation with flowchart, methodology
            table, literature review matrix, and block diagram.
          </p>
        </div>

        {deck && (
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="inline-flex items-center gap-2 rounded-xl bg-[#7A1C1C] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5F1515] disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Download .PPTX ({deck.slide_count} Slides)
          </button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-5 lg:col-span-4">
          <PaperSelector
            papers={papers}
            selectedIds={selectedIds}
            onChange={setSelectedIds}
            mode="multiple"
            maxSelect={5}
            title="Source Papers (1–5)"
          />

          <div className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">Presentation Template</h3>

            <div className="space-y-2">
              {[
                {
                  id: 'academic_review' as const,
                  name: 'Academic Review (Maroon & Orange)',
                  desc: '17-slide engineering review deck with flowchart & tables',
                },
                {
                  id: 'modern_indigo' as const,
                  name: 'Modern Minimal (Indigo & Slate)',
                  desc: 'Clean SaaS-style academic research presentation',
                },
                {
                  id: 'custom' as const,
                  name: 'Custom .PPTX Template',
                  desc: 'Upload your own PowerPoint template file',
                },
              ].map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplateStyle(tpl.id)}
                  className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition ${
                    templateStyle === tpl.id
                      ? 'border-indigo-500 bg-indigo-50/70'
                      : 'border-slate-200/80 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">{tpl.name}</p>
                  <p className="text-[11px] text-slate-500">{tpl.desc}</p>
                </button>
              ))}
            </div>

            {templateStyle === 'custom' && (
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 px-3 py-2.5 text-xs font-medium text-indigo-700">
                <FileUp className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {templateFile ? templateFile.name : 'Choose custom .pptx template'}
                </span>
                <input
                  type="file"
                  accept=".pptx"
                  className="hidden"
                  onChange={(e) => setTemplateFile(e.target.files?.[0] || null)}
                />
              </label>
            )}

            <div className="space-y-2.5 border-t border-slate-100 pt-3">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Custom Presentation Title (optional)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Subtitle / Review Tag"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Institution"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Department"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={presenters}
                onChange={(e) => setPresenters(e.target.value)}
                placeholder="Presented by"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
              <input
                type="text"
                value={projectGuide}
                onChange={(e) => setProjectGuide(e.target.value)}
                placeholder="Project Guide"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || selectedIds.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Building 17-Slide Deck...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate PPT Deck
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Preview */}
        <div className="space-y-5 lg:col-span-8">
          {generating ? (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton className="h-9 w-3/4" />
              <Skeleton className="h-40 w-full" />
              <Skeleton className="h-44 w-full" />
            </div>
          ) : !deck ? (
            <EmptyState
              icon={Presentation}
              title="Generate a structured PowerPoint presentation"
              description="Select one or more papers, customize your institution/presenter metadata, and generate a ready-to-present 17-slide .pptx deck matching the Academic Review template."
            />
          ) : (
            <div className="space-y-5">
              {/* Slide 1 Preview */}
              <div className="rounded-2xl border border-orange-200 bg-[#FCF9F4] p-6 shadow-xs">
                <p className="text-[11px] font-bold tracking-wider text-[#EA580C] uppercase">
                  Slide 01 · {deck.subtitle}
                </p>
                <h2 className="mt-2 text-2xl font-bold text-[#7A1C1C]">{deck.title}</h2>
                <div className="mt-2 h-1 w-14 rounded-full bg-[#EA580C]" />
                <p className="mt-3 text-xs font-semibold text-[#7A1C1C]">{deck.institution}</p>
                <p className="text-xs text-slate-600">{deck.department}</p>
                <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-[#EA580C]">Presented by:</span>{' '}
                    <span className="text-slate-700">{deck.presenters}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#EA580C]">Project Guide:</span>{' '}
                    <span className="text-slate-700">{deck.project_guide}</span>
                  </div>
                </div>
              </div>

              {/* Problem Statement & Objectives */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-orange-200 bg-[#FFF3EB] p-5">
                  <p className="text-[11px] font-bold text-[#EA580C] uppercase">
                    Slide 03 · Proposed Problem
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-800">
                    {deck.proposed_problem_statement}
                  </p>
                </div>
                <div className="rounded-2xl border border-orange-200 bg-white p-5">
                  <p className="text-[11px] font-bold text-[#EA580C] uppercase">
                    Slide 05 · Objectives
                  </p>
                  <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-slate-700">
                    {deck.objectives.map((o, idx) => (
                      <li key={idx}>{o}</li>
                    ))}
                  </ol>
                </div>
              </div>

              {/* Slide 12 & 15 Visual Preview (Methodology + Flowchart) */}
              <MethodologyVisuals
                pipeline={deck.methodology_pipeline}
                steps={deck.methodology_steps}
                flowchart={deck.flowchart}
              />

              {/* Slide 14 Block Diagram */}
              <div className="rounded-2xl border border-orange-200 bg-[#FCF9F4] p-5">
                <p className="text-[11px] font-bold text-[#EA580C] uppercase">
                  Slide 14 · System Architecture Block Diagram
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  {[
                    { title: 'Input & Pre-processing', items: deck.block_layer_1 },
                    { title: 'Feature & Model Layer', items: deck.block_layer_2 },
                    { title: 'Assessment & Output', items: deck.block_layer_3 },
                  ].map((col) => (
                    <div key={col.title} className="space-y-2">
                      <p className="text-[11px] font-bold text-[#7A1C1C] uppercase">{col.title}</p>
                      {col.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-orange-300 bg-white px-3 py-2 text-center text-xs font-medium text-[#7A1C1C]"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>

              {/* References */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5">
                <p className="text-[11px] font-bold text-[#EA580C] uppercase">
                  Slide 16 · Selected References
                </p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-slate-600">
                  {deck.references.map((ref, idx) => (
                    <li key={idx}>{ref}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

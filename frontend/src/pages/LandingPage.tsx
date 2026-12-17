import { motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileSearch,
  FileText,
  GitCompareArrows,
  Layers,
  Lightbulb,
  MessageSquareQuote,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const features = [
  {
    icon: MessageSquareQuote,
    title: 'Citation-Grounded AI Chat',
    description:
      'Ask questions across one or multiple papers. Every answer includes exact paper titles, page numbers, and verbatim excerpts.',
  },
  {
    icon: Sparkles,
    title: 'Structured Paper Summarizer',
    description:
      'Generate Quick, Detailed, Abstract, Methodology, Results, or Conclusion summaries organized into clear academic sections.',
  },
  {
    icon: GitCompareArrows,
    title: 'Multi-Paper Comparison',
    description:
      'Compare 2–5 papers side-by-side across datasets, algorithms, evaluation metrics, findings, strengths, and limitations.',
  },
  {
    icon: BookOpenCheck,
    title: 'Literature Review Generator',
    description:
      'Synthesize selected papers into structured academic chapters with source-backed claims, in-text citations, and references.',
  },
  {
    icon: Lightbulb,
    title: 'Research Gap Discovery',
    description:
      'Surface underexplored topics, conflicting empirical findings, and AI-hypothesized future directions tied to source papers.',
  },
  {
    icon: FileText,
    title: 'Academic PDF Export',
    description:
      'Download clean, publication-ready PDF reports with heading hierarchy, comparison tables, citations, and page numbering.',
  },
];

const steps = [
  {
    step: '01',
    icon: UploadCloud,
    title: 'Upload Research PDFs',
    description:
      'Drag and drop academic papers. PyMuPDF extracts page-level text and metadata automatically.',
  },
  {
    step: '02',
    icon: Layers,
    title: 'Semantic Vector Indexing',
    description:
      'Papers are chunked and embedded with Sentence Transformers into user-isolated ChromaDB collections.',
  },
  {
    step: '03',
    icon: FileSearch,
    title: 'Retrieve & Reason with Gemini',
    description:
      'Relevant passages are retrieved via semantic search and grounded in Gemini responses with zero fabricated citations.',
  },
  {
    step: '04',
    icon: BookOpenCheck,
    title: 'Export Academic Reports',
    description:
      'Turn insights into structured summaries, comparison matrices, literature reviews, and formatted PDFs.',
  },
];

const benefits = [
  'Eliminates manual skimming across dozens of dense PDFs',
  'Strictly grounded RAG answers that refuse to hallucinate missing facts',
  'Strict per-user document isolation in ChromaDB and SQL storage',
  'Built for college students, thesis writers, engineers, and academic labs',
];

export function LandingPage() {
  useDocumentTitle('Your Research, Understood');
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <Logo size="md" />
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="transition hover:text-slate-900">
              Features
            </a>
            <a href="#how-it-works" className="transition hover:text-slate-900">
              How It Works
            </a>
            <a href="#benefits" className="transition hover:text-slate-900">
              Benefits
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {user ? (
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
              >
                Open Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white">
        <div className="mx-auto max-w-7xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="mx-auto max-w-3xl text-center"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/70 px-3.5 py-1 text-xs font-medium text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              RAG-Powered Academic Research Workspace
            </div>

            <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">
              Your Research,{' '}
              <span className="font-editorial font-medium italic text-indigo-600">
                Understood.
              </span>
            </h1>

            <p className="mt-5 text-lg leading-relaxed text-slate-600 sm:text-xl">
              Read smarter. Compare research. Discover insights.
            </p>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
              Upload multiple PDF papers, chat with verifiable page-level citations, compare
              methodologies side-by-side, uncover research gaps, and export academic literature
              reviews in minutes.
            </p>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to={user ? '/dashboard' : '/signup'}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm shadow-indigo-600/20 transition hover:bg-indigo-700"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
              >
                Explore Features
              </a>
            </div>
          </motion.div>

          {/* Subtle Product Preview Frame */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="mx-auto mt-14 max-w-5xl rounded-2xl border border-slate-200/90 bg-slate-50/70 p-2.5 shadow-xl shadow-slate-900/5"
          >
            <div className="rounded-xl border border-slate-200/80 bg-white p-5 sm:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                  <span className="h-2.5 w-2.5 rounded-full bg-slate-200" />
                  <span className="ml-2 text-xs font-medium text-slate-500">
                    LiteraMind Workspace · Grounded RAG Session
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Source-Verified Citations
                </span>
              </div>

              <div className="mt-5 grid gap-5 md:grid-cols-3">
                <div className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-4">
                  <p className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Indexed Corpus
                  </p>
                  <div className="mt-3 space-y-2.5">
                    {[
                      'Attention Is All You Need (2017)',
                      'Retrieval-Augmented Generation (2020)',
                      'LoRA: Low-Rank Adaptation (2021)',
                    ].map((title) => (
                      <div
                        key={title}
                        className="flex items-center gap-2 rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs font-medium text-slate-700"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0 text-indigo-600" />
                        <span className="truncate">{title}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200/70 bg-white p-4 md:col-span-2">
                  <p className="text-xs font-medium text-slate-400">Research Query</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    How do RAG architectures reduce parametric hallucinations compared to
                    closed-book models?
                  </p>
                  <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
                    RAG combines a pre-trained parametric seq2seq generator with a non-parametric
                    dense vector index retrieved at inference time, allowing provenance checks and
                    dynamic knowledge updates without full retraining.
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[11px] font-medium text-indigo-700">
                      Retrieval-Augmented Generation · Page 2
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50/70 px-2.5 py-1 text-[11px] font-medium text-violet-700">
                      Page Excerpt Attached
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Feature Cards */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
            Capabilities
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Built for rigorous academic workflows
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Every tool in LiteraMind AI is designed to speed up comprehension while preserving
            scientific accuracy and traceability.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:border-indigo-200 hover:shadow-md hover:shadow-slate-900/5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{feat.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-y border-slate-200/80 bg-white py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold tracking-wider text-violet-600 uppercase">
              RAG Architecture
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              How LiteraMind AI works
            </h2>
            <p className="mt-3 text-base text-slate-600">
              From raw academic PDFs to verified citations and publication-grade PDF reports in
              four transparent stages.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider text-indigo-600">
                      STEP {item.step}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-700 shadow-2xs ring-1 ring-slate-200/80">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefits Section */}
      <section id="benefits" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 rounded-3xl border border-slate-200/80 bg-white p-8 shadow-xs sm:p-12 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
              Why LiteraMind AI
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Move from reading papers to producing insights
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Whether you are preparing a B.Tech/M.Tech thesis, writing a conference survey, or
              exploring a new ML domain, LiteraMind keeps every insight anchored to real pages.
            </p>
            <div className="mt-7">
              <Link
                to={user ? '/dashboard' : '/signup'}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Start Free Workspace
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <ul className="space-y-4">
            {benefits.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/60 p-4"
              >
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
                <span className="text-sm font-medium text-slate-800">{benefit}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <Logo size="sm" />
          <p>
            LiteraMind AI · Intelligent Research Paper Assistant · Powered by FastAPI, LangChain,
            ChromaDB & Gemini
          </p>
          <div className="flex items-center gap-5">
            <Link to="/login" className="hover:text-slate-800">
              Login
            </Link>
            <Link to="/signup" className="hover:text-slate-800">
              Sign Up
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

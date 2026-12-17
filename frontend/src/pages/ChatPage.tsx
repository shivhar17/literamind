import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  History,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { MethodologyVisuals } from '../components/MethodologyVisuals';
import { PaperSelector } from '../components/PaperSelector';
import { useToast } from '../context/ToastContext';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { api } from '../services/api';
import type { ChatMessage, ChatSession, Paper } from '../types';

const SUGGESTED_QUESTIONS = [
  'What is the main objective of this paper?',
  'Give me the system flowchart and methodology table.',
  'Explain the methodology in simple language.',
  'What dataset was used?',
  'What are the limitations?',
  'What are the key findings?',
];

export function ChatPage() {
  useDocumentTitle('AI Research Chat');
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [papers, setPapers] = useState<Paper[]>([]);
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingInit, setLoadingInit] = useState(true);
  const [sending, setSending] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const [paperList, sessionList] = await Promise.all([
        api.listPapers(),
        api.listChatSessions(),
      ]);
      setPapers(paperList);
      setSessions(sessionList);

      const paramPaperId = searchParams.get('paperId');
      if (paramPaperId && paperList.some((p) => p.id === paramPaperId && p.status === 'ready')) {
        setSelectedPaperIds([paramPaperId]);
      } else if (paperList.some((p) => p.status === 'ready')) {
        const firstReady = paperList.find((p) => p.status === 'ready');
        if (firstReady) setSelectedPaperIds([firstReady.id]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load chat workspace.';
      showToast('Failed to load chat', msg, 'error');
    } finally {
      setLoadingInit(false);
    }
  }, [searchParams, showToast]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const selectSession = (session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    if (session.paper_ids.length > 0) {
      setSelectedPaperIds(session.paper_ids);
    }
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setMessages([]);
  };

  const handleClearCurrentChat = async () => {
    if (activeSessionId) {
      try {
        await api.deleteChatSession(activeSessionId);
        setSessions((prev) => prev.filter((s) => s.id !== activeSessionId));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to delete session.';
        showToast('Error', msg, 'error');
        return;
      }
    }
    setActiveSessionId(null);
    setMessages([]);
    showToast('Chat cleared', 'Started a fresh research conversation.', 'info');
  };

  const sendQuestion = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || sending) return;
    if (selectedPaperIds.length === 0) {
      showToast('Select a paper', 'Choose at least one indexed paper to query.', 'error');
      return;
    }

    const tempUserMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: trimmed,
      citations: [],
      created_at: new Date().toISOString(),
    };
    const tempAssistantId = `assistant-${Date.now()}`;
    const tempAssistantMsg: ChatMessage = {
      id: tempAssistantId,
      role: 'assistant',
      content: '',
      citations: [],
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, tempUserMsg, tempAssistantMsg]);
    setInput('');
    setSending(true);

    try {
      let resolvedSessionId = activeSessionId;
      await api.chatStream(
        {
          question: trimmed,
          paper_ids: selectedPaperIds,
          session_id: activeSessionId,
        },
        (event) => {
          if (event.type === 'token' && event.delta) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + event.delta } : m
              )
            );
          } else if (event.type === 'done' && event.message) {
            if (event.session_id) {
              resolvedSessionId = event.session_id;
              setActiveSessionId(event.session_id);
            }
            const finalMsg = event.message;
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? finalMsg : m))
            );
          } else if (event.type === 'error') {
            throw new Error(event.detail || 'Streaming error');
          }
        }
      );

      // Refresh session history list
      const updatedSessions = await api.listChatSessions();
      setSessions(updatedSessions);
      if (resolvedSessionId) {
        setActiveSessionId(resolvedSessionId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate response.';
      showToast('Chat failed', msg, 'error');
      setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">AI Research Chat</h1>
          <p className="mt-1 text-sm text-slate-500">
            Ask questions grounded in your uploaded PDFs with verifiable page citations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <MessageSquarePlus className="h-4 w-4 text-indigo-600" />
            New Chat
          </button>
          {(messages.length > 0 || activeSessionId) && (
            <button
              type="button"
              onClick={handleClearCurrentChat}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
              Clear Chat
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Paper selector & History */}
        <div className="space-y-5 lg:col-span-4">
          {loadingInit ? (
            <div className="h-72 animate-pulse rounded-2xl bg-slate-200/70" />
          ) : (
            <PaperSelector
              papers={papers}
              selectedIds={selectedPaperIds}
              onChange={setSelectedPaperIds}
              mode="multiple"
              title="Papers in Context"
            />
          )}

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-slate-500" />
              <h3 className="text-sm font-semibold text-slate-900">Conversation History</h3>
            </div>
            <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
              {sessions.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-400">
                  No saved conversations yet.
                </p>
              ) : (
                sessions.map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => selectSession(session)}
                    className={`w-full rounded-xl border px-3 py-2 text-left transition ${
                      activeSessionId === session.id
                        ? 'border-indigo-500/60 bg-indigo-50/70'
                        : 'border-slate-200/70 hover:bg-slate-50'
                    }`}
                  >
                    <p className="truncate text-xs font-medium text-slate-900">{session.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {session.messages.length} messages ·{' '}
                      {new Date(session.updated_at).toLocaleDateString()}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right column: Chat workspace */}
        <div className="flex h-[680px] flex-col rounded-2xl border border-slate-200/80 bg-white shadow-xs lg:col-span-8">
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center">
                <EmptyState
                  icon={Sparkles}
                  title="Start a citation-backed research chat"
                  description="Select one or more papers on the left, then ask any question or choose a suggested prompt below."
                />
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendQuestion(q)}
                      className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200/80 bg-slate-50/70 text-slate-800'
                    }`}
                  >
                    {msg.insufficient_info && (
                      <div className="mb-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-100/80 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Insufficient evidence in selected papers
                      </div>
                    )}

                    <div className="whitespace-pre-wrap">
                      {msg.content || (
                        <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Retrieving passages and drafting grounded answer...
                        </span>
                      )}
                    </div>

                    {msg.role === 'assistant' && msg.visual_spec && (
                      <MethodologyVisuals
                        pipeline={msg.visual_spec.methodology_pipeline}
                        steps={msg.visual_spec.methodology_steps}
                        flowchart={msg.visual_spec.flowchart}
                      />
                    )}

                    {msg.role === 'assistant' && msg.citations && msg.citations.length > 0 && (
                      <div className="mt-3 border-t border-slate-200/80 pt-3">
                        <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                          <BookOpen className="h-3.5 w-3.5 text-indigo-600" />
                          Source Citations ({msg.citations.length})
                        </p>
                        <div className="space-y-2">
                          {msg.citations.map((cit, idx) => (
                            <div
                              key={`${cit.paper_id}-${cit.page_number}-${idx}`}
                              className="rounded-xl border border-slate-200/80 bg-white p-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900">
                                  {cit.paper_title}
                                </span>
                                <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                                  Page {cit.page_number}
                                </span>
                              </div>
                              <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-slate-600 italic">
                                &ldquo;{cit.excerpt}&rdquo;
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-slate-100 bg-slate-50/50 p-3.5"
          >
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask a question grounded in the selected papers..."
                disabled={sending}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Ask
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

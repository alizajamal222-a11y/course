import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, Send, Trash2, X } from 'lucide-react';
import { academyApi } from '../lib/api';
import type { ChatMessage, CourseWithProgress } from '../types/academy';

interface TutorChatPanelProps {
  variant: 'page' | 'drawer';
  messages: ChatMessage[];
  courses: CourseWithProgress[];
  selectedCourseId?: string;
  selectedLessonId?: string;
  onSelectCourseId: (courseId: string) => void;
  onMessagesUpdated: (messages: ChatMessage[]) => void;
  onClose?: () => void;
}

const STARTER_PROMPTS = [
  'Summarize my current module key concepts',
  'Quiz me with 3 practice questions',
  'Create a focused 3-day study plan',
];

export function TutorChatPanel({
  variant,
  messages,
  courses,
  selectedCourseId,
  selectedLessonId,
  onSelectCourseId,
  onMessagesUpdated,
  onClose,
}: TutorChatPanelProps) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  const safeMessages = Array.isArray(messages)
    ? messages.filter(
        (m): m is ChatMessage =>
          Boolean(m && typeof m.id === 'string' && typeof m.text === 'string')
      )
    : [];
  const safeCourses = Array.isArray(courses)
    ? courses.filter((c): c is CourseWithProgress => Boolean(c && typeof c.id === 'string'))
    : [];

  useEffect(() => {
    try {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch {
      // Ignore smooth scroll errors in constrained viewports
    }
  }, [safeMessages.length, sending]);

  async function submitMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    setInput('');

    const baseMessages = safeMessages;
    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      role: 'user',
      text: trimmed,
      courseId: selectedCourseId || undefined,
      createdAt: new Date().toISOString(),
    };
    onMessagesUpdated([...baseMessages, optimisticMsg]);

    try {
      const result = await academyApi.sendChatMessage({
        message: trimmed,
        courseId: selectedCourseId || undefined,
        lessonId: selectedLessonId || undefined,
      });
      const nextEntries = [result?.userMessage, result?.assistantMessage].filter(
        (m): m is ChatMessage => Boolean(m && typeof m.id === 'string' && typeof m.text === 'string')
      );
      if (nextEntries.length === 0) {
        throw new Error('Al-Kawthar AI returned an incomplete response. Please try again.');
      }
      onMessagesUpdated([...baseMessages.filter((m) => m.id !== tempId), ...nextEntries]);
    } catch (err) {
      onMessagesUpdated(baseMessages.filter((m) => m.id !== tempId));
      setInput(trimmed);
      setError(err instanceof Error ? err.message : 'Unable to reach Al-Kawthar AI Study Tutor.');
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitMessage(input);
  }

  async function handleClear() {
    setError(null);
    try {
      await academyApi.clearChatHistory();
      onMessagesUpdated([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not clear conversation history.');
    }
  }

  const containerClasses =
    variant === 'page'
      ? 'bg-white border border-slate-200 rounded-2xl flex flex-col h-[min(680px,calc(100vh-12rem))] min-h-[460px] overflow-hidden'
      : 'fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white border-l border-slate-200 shadow-2xl flex flex-col';

  const panel = (
    <section aria-label="Al-Kawthar AI Study Tutor" className={containerClasses}>
      {/* Navy Header */}
      <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-lg bg-[#193764] flex items-center justify-center shrink-0">
            <Bot className="h-5 w-5 text-blue-200" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
              Al-Kawthar AI Study Tutor
            </h2>
            <p className="text-xs text-blue-200 truncate">
              Al-Kawthar University PDC · Courses &amp; Marks Context
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleClear}
            title="Clear conversation"
            aria-label="Clear conversation"
            className="rounded-lg p-2 text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          {variant === 'drawer' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Tutor"
              className="rounded-lg p-2 text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Context Selector Bar */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <label htmlFor={`tutor-ctx-${variant}`} className="text-xs font-semibold text-slate-600 whitespace-nowrap">
          Course Focus:
        </label>
        <select
          id={`tutor-ctx-${variant}`}
          value={selectedCourseId || ''}
          onChange={(e) => onSelectCourseId(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0A192F] focus:border-[#0A192F] focus:outline-none"
        >
          <option value="">All Enrolled Courses</option>
          {safeCourses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} — {c.title}
            </option>
          ))}
        </select>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-white">
        {safeMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
            <div className="h-12 w-12 rounded-xl bg-[#F2F6FC] border border-slate-200 flex items-center justify-center mb-3">
              <Bot className="h-6 w-6 text-[#0A192F]" />
            </div>
            <p className="font-display text-base font-bold text-[#0A192F]">
              Ask Al-Kawthar AI anything about your coursework
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
              Request explanations, concept breakdowns, practice questions, or personalized study schedules.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void submitMessage(prompt)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-[#0A192F] hover:bg-slate-100 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {safeMessages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-[#0A192F] text-white'
                        : 'bg-slate-50 border border-slate-200 text-[#0A192F]'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}
            {sending && (
              <div className="flex justify-start">
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs font-medium text-slate-500">
                  Al-Kawthar AI is preparing your answer...
                </div>
              </div>
            )}
          </>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Starter Chips when conversation already started */}
      {safeMessages.length > 0 && !sending && (
        <div className="px-5 py-2 border-t border-slate-100 bg-slate-50/70 flex items-center gap-2 overflow-x-auto shrink-0">
          {STARTER_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => void submitMessage(prompt)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A192F] hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mx-5 my-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 shrink-0"
        >
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleFormSubmit}
        className="p-4 border-t border-slate-200 bg-white flex items-center gap-2.5 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Al-Kawthar AI a question..."
          aria-label="Message Al-Kawthar AI Study Tutor"
          className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-[#0A192F] placeholder:text-slate-400 focus:bg-white focus:border-[#0A192F] focus:outline-none focus:ring-2 focus:ring-[#0A192F]/15"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="inline-flex items-center justify-center rounded-lg bg-[#0A192F] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#112647] disabled:opacity-50 shrink-0"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );

  if (variant === 'drawer') {
    return (
      <>
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-[#0A192F]/35 backdrop-blur-[1px]"
        />
        {panel}
      </>
    );
  }

  return panel;
}

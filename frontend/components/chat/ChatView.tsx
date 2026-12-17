'use client';

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Agent, BriefRecord, ChatMessage, Escalation, Task } from '@bharat-ai-office/shared';
import { useChatThread } from '@/hooks/useChatThread';
import { approveEscalation, denyEscalation, sendChatMessage } from '@/lib/daemonApi';
import { AgentAvatar } from '@/components/office/AgentAvatar';
import { Button } from '@/components/ui/Button';
import { MarkdownText } from './MarkdownText';
import { PlanCard } from './PlanCard';

const STARTERS = [
  'Build a one-page website for a local bakery',
  'Write clear API docs for a simple to-do app',
  'Compare the top 5 note-taking apps in a short report',
  'What is everyone working on right now?',
];

function SuggestionChips({ items, onPick, disabled }: { items: string[]; onPick: (s: string) => void; disabled: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map((s) => (
        <button
          key={s}
          type="button"
          disabled={disabled}
          onClick={() => onPick(s)}
          className="min-h-9 rounded-full border border-line bg-surface px-3.5 py-1.5 text-left text-[13px] text-ink-muted transition-colors hover:border-violet/50 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet/50 disabled:opacity-40"
        >
          {s}
        </button>
      ))}
    </div>
  );
}

function AlertCard({ message, escalations }: { message: ChatMessage; escalations: Escalation[] }) {
  const alert = message.meta?.alert;
  const escalation = alert?.escalationId ? escalations.find((e) => e.id === alert.escalationId) : undefined;
  const [busy, setBusy] = useState(false);

  async function resolve(fn: (id: number) => Promise<Escalation>) {
    if (!escalation) return;
    setBusy(true);
    try {
      await fn(escalation.id);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="status" className="rounded-2xl border border-amber/40 bg-amber/5 px-4 py-3 text-[14px] text-ink-muted">
      <MarkdownText>{message.content}</MarkdownText>
      {escalation?.resolution === 'pending' && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="secondary" tone="green" disabled={busy} onClick={() => resolve(approveEscalation)}>
            Approve
          </Button>
          <Button size="sm" variant="secondary" tone="magenta" disabled={busy} onClick={() => resolve(denyEscalation)}>
            Deny
          </Button>
        </div>
      )}
      {escalation && escalation.resolution !== 'pending' && (
        <p className="mt-2 text-[12px] text-ink-faint">You {escalation.resolution} this.</p>
      )}
    </div>
  );
}

interface ChatViewProps {
  threadId?: string;
  agents: Agent[];
  tasks: Task[];
  brief: BriefRecord | null;
  escalations: Escalation[];
}

export function ChatView({ threadId, agents, tasks, brief, escalations }: ChatViewProps) {
  const router = useRouter();
  const { thread, messages, loading, notFound, reload } = useChatThread(threadId);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const nova = agents.find((a) => a.id === 'nova');

  // Only the newest plan in a thread is interactive — older ones are history.
  const lastPlanId = [...messages].reverse().find((m) => m.meta?.plan)?.id;
  // The plan card shows the current project's tasks only if this thread started it.
  const ownsProject = Boolean(thread?.project_created_at && brief && thread.project_created_at === brief.createdAt);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, pending]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || pending) return;
    setPending(content);
    setDraft('');
    setError(null);
    try {
      const res = await sendChatMessage(content, threadId);
      if (!threadId) router.replace(`/chat/${res.threadId}`);
      else await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nova could not reply.');
      setDraft(content);
      if (threadId) await reload();
    } finally {
      setPending(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(draft);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(draft);
    }
  }

  if (threadId && notFound) {
    return <p className="mx-auto mt-16 max-w-md text-center text-sm text-ink-muted">This chat doesn&apos;t exist anymore.</p>;
  }

  const empty = !threadId && !pending;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-6">
          {empty && (
            <div className="mt-[12vh] text-center animate-fade-slide-up">
              {nova && (
                <div className="mb-4 flex justify-center">
                  <AgentAvatar agent={nova} status="idle" size={56} />
                </div>
              )}
              <h1 className="text-2xl font-semibold tracking-tight text-ink">What should the office work on?</h1>
              <p className="mt-2 text-[14px] text-ink-muted">
                Tell Nova what you need. She&apos;ll plan it with the team and show you the plan before anyone starts.
              </p>
              <div className="flex justify-center">
                <SuggestionChips items={STARTERS} onPick={(s) => void send(s)} disabled={Boolean(pending)} />
              </div>
            </div>
          )}

          {loading && <p className="text-center text-[13px] text-ink-faint">Loading chat…</p>}

          <ol className="space-y-5" aria-live="polite">
            {messages.map((m) => {
              if (m.role === 'user') {
                return (
                  <li key={m.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5 text-[14px] text-ink">
                      {m.content}
                    </div>
                  </li>
                );
              }
              if (m.role === 'system') {
                return (
                  <li key={m.id}>
                    {m.meta?.alert ? (
                      <AlertCard message={m} escalations={escalations} />
                    ) : (
                      <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-[14px] text-ink-muted">
                        <MarkdownText>{m.content}</MarkdownText>
                        {m.meta?.suggestions && (
                          <SuggestionChips items={m.meta.suggestions} onPick={(s) => void send(s)} disabled={Boolean(pending)} />
                        )}
                      </div>
                    )}
                  </li>
                );
              }
              return (
                <li key={m.id} className="flex gap-3">
                  {nova && (
                    <div className="mt-0.5 shrink-0">
                      <AgentAvatar agent={nova} status="idle" size={30} />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-[14px] text-ink-muted">
                    <p className="mb-1 text-[12px] font-semibold text-violet">Nova</p>
                    <MarkdownText>{m.content}</MarkdownText>
                    {m.meta?.plan && m.id === lastPlanId && <PlanCard brief={ownsProject ? brief : null} tasks={ownsProject ? tasks : []} />}
                    {m.meta?.suggestions && (
                      <SuggestionChips items={m.meta.suggestions} onPick={(s) => void send(s)} disabled={Boolean(pending)} />
                    )}
                  </div>
                </li>
              );
            })}

            {pending && (
              <>
                <li className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5 text-[14px] text-ink">
                    {pending}
                  </div>
                </li>
                <li className="flex items-center gap-3" aria-label="Nova is thinking">
                  {nova && <AgentAvatar agent={nova} status="working" size={30} />}
                  <span className="flex gap-1">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="h-2 w-2 animate-pulse-dot rounded-full bg-violet" style={{ animationDelay: `${i * 0.2}s` }} />
                    ))}
                  </span>
                </li>
              </>
            )}
          </ol>
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="sticky bottom-0 border-t border-line bg-void/95 backdrop-blur">
        <form onSubmit={onSubmit} className="mx-auto w-full max-w-3xl px-4 py-3">
          {error && (
            <p role="alert" className="mb-2 text-[13px] text-magenta">
              {error}
            </p>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-surface px-3 py-2 transition-colors focus-within:border-violet/60 focus-within:ring-2 focus-within:ring-violet/20">
            <label htmlFor="chat-input" className="sr-only">
              Message Nova
            </label>
            <textarea
              id="chat-input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder="Message Nova…"
              className="max-h-48 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[14px] text-ink outline-none placeholder:text-ink-faint [field-sizing:content]"
            />
            <Button type="submit" variant="primary" tone="violet" size="sm" disabled={!draft.trim() || Boolean(pending)} className="mb-1">
              Send
            </Button>
          </div>
          <p className="mt-1.5 text-center text-[11px] text-ink-faint">Enter to send · Shift+Enter for a new line</p>
        </form>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { EMPLOYEE_ROSTER, type BriefRecord, type Task } from '@bharat-ai-office/shared';
import { planAction } from '@/lib/daemonApi';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

function agentName(id: string): string {
  return EMPLOYEE_ROSTER.find((a) => a.id === id)?.name ?? id;
}

function DraftRow({ task, onError }: { task: Task; onError: (msg: string) => void }) {
  const [title, setTitle] = useState(task.title);
  const [busy, setBusy] = useState(false);

  async function run(action: Parameters<typeof planAction>[0]) {
    setBusy(true);
    try {
      await planAction(action);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not update the plan.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-line bg-void/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`title-${task.id}`}>Task title</label>
        <input
          id={`title-${task.id}`}
          value={title}
          disabled={busy}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== task.title && void run({ action: 'update', id: task.id, title })}
          className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-[14px] font-medium text-ink outline-none transition-colors hover:border-line focus:border-violet/60 focus-visible:ring-2 focus-visible:ring-violet/20"
        />
        <label className="sr-only" htmlFor={`agent-${task.id}`}>Assigned to</label>
        <select
          id={`agent-${task.id}`}
          value={task.agent_id}
          disabled={busy}
          onChange={(e) => void run({ action: 'update', id: task.id, agentId: e.target.value })}
          className="min-h-9 rounded-lg border border-line bg-surface px-2 text-[13px] text-ink-muted outline-none focus:border-violet/60"
        >
          {EMPLOYEE_ROSTER.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} — {a.role}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={() => void run({ action: 'remove', id: task.id })}
          aria-label={`Remove task ${task.title}`}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-faint transition-colors hover:bg-magenta/10 hover:text-magenta focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-magenta/40 disabled:opacity-40"
        >
          ✕
        </button>
      </div>
      {task.description && <p className="mt-1 px-2 text-[12px] leading-snug text-ink-faint">{task.description}</p>}
      {task.depends_on.length > 0 && (
        <p className="mt-1 px-2 font-mono text-[11px] text-ink-faint">after: {task.depends_on.join(', ')}</p>
      )}
    </li>
  );
}

/**
 * Nova's proposed plan: the draft tasks are its live content, so edits made
 * here (or anywhere) show immediately via the Realtime task feed. Nothing is
 * dispatched until Approve flips the drafts to idle.
 */
export function PlanCard({ brief, tasks }: { brief: BriefRecord | null; tasks: Task[] }) {
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drafts = tasks.filter((t) => t.status === 'draft');
  const awaiting = brief?.status === 'awaiting_approval';

  if (!awaiting) {
    if (tasks.length === 0) {
      return <p className="mt-3 text-[12px] text-ink-faint">This plan is no longer active.</p>;
    }
    const done = tasks.filter((t) => t.status === 'done').length;
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
        <Badge tone="green">Plan approved</Badge>
        <span>
          {done} of {tasks.length} tasks done
        </span>
      </div>
    );
  }

  async function approve() {
    setApproving(true);
    setError(null);
    try {
      await planAction({ action: 'approve' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not approve the plan.');
    } finally {
      setApproving(false);
    }
  }

  return (
    <section aria-label="Proposed plan" className="mt-3 rounded-2xl border border-violet/40 bg-violet/5 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-violet">Proposed plan · {drafts.length} tasks</h3>
        <span className="text-[12px] text-ink-faint">Edit anything, then approve</span>
      </div>
      <ul className="space-y-2">
        {drafts.map((t) => (
          <DraftRow key={`${t.id}-${t.updated_at}`} task={t} onError={setError} />
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-2 text-[12px] text-magenta">
          {error}
        </p>
      )}
      <div className="mt-3 flex justify-end">
        <Button variant="primary" tone="violet" onClick={approve} disabled={approving || drafts.length === 0}>
          {approving ? 'Starting…' : `Approve & start ${drafts.length} tasks`}
        </Button>
      </div>
    </section>
  );
}

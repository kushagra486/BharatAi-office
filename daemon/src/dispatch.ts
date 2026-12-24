import type { Task } from '@bharat-ai-office/shared';
import { ROSTER } from '@bharat-ai-office/shared';
import { supabaseHive as hive } from '@bharat-ai-office/shared/server';
import { agentRunner } from './agents/AgentRunner';
import { ensureRepo, resetWorkdir } from './git/gitModule';
import { env } from './env';

// The `brief` row is a singleton (id=1) that gets deleted and re-created
// fresh for each new project (supabaseHive.clearProject / setBrief) — its
// created_at changing is how this worker notices a *new* project started
// (as opposed to the current one just changing status) and wipes its local
// workdir so the previous project's files don't leak into the next one.
// Starts as `undefined` (not yet observed) rather than `null`, so the very
// first poll after boot always resets once — harmless on a fresh container
// (the workdir's already empty) and correct after a mid-life abandon+retry
// where this in-memory value was never set for the project now live in the
// DB.
let lastKnownBriefEpoch: string | undefined | null;

async function syncWorkdirToCurrentProject(): Promise<void> {
  const brief = await hive.getBrief();
  const currentEpoch = brief?.createdAt ?? null;
  if (currentEpoch === lastKnownBriefEpoch) return;
  if (currentEpoch === null) {
    // No project right now (abandoned, nothing submitted yet) — nothing to
    // reset for; the eventual next real brief will differ from whatever we
    // last reset to and trigger a reset then.
    lastKnownBriefEpoch = currentEpoch;
    return;
  }
  // Don't wipe files out from under a still-running agent — defer to the
  // next poll tick instead. In practice this shouldn't happen (a new
  // project's tasks only exist once the old ones are gone), but it's a
  // cheap guard against a narrow race.
  if (agentRunner.activeCount() > 0) return;

  console.log(`[dispatch] new project detected (brief created_at ${currentEpoch}) — resetting worker workdir`);
  await resetWorkdir();
  await ensureRepo();
  lastKnownBriefEpoch = currentEpoch;
}

// Replaces the ready-task-selection half of the old daemon/src/nova/nova.ts's
// dispatchReadyTasks — the LLM-reasoning half (escalation triage, QA pass)
// moved to a Netlify Scheduled Function since it doesn't need a persistent
// process, but *this* half calls agentRunner.startTask directly and has to
// stay in the same process as AgentRunner (the real file/git work can't be
// serverless — PRD §5.1). This worker is now the only thing that starts
// employee task runs; Nova's scheduled function no longer touches AgentRunner
// at all, so both sides only ever coordinate through the Postgres tasks
// table, never in-process.
function isReady(task: Task, tasksById: Map<string, Task>): boolean {
  if (task.status !== 'idle') return false;
  return task.depends_on.every((depId) => tasksById.get(depId)?.status === 'done');
}

export async function dispatchReadyTasks(): Promise<void> {
  await syncWorkdirToCurrentProject();

  const tasks = await hive.listTasks();
  const tasksById = new Map(tasks.map((t) => [t.id, t]));

  for (const task of tasks) {
    if (agentRunner.atCapacity()) break; // hard cap (env.MAX_CONCURRENT_SESSIONS) — remaining ready tasks wait for a slot
    if (!isReady(task, tasksById)) continue;
    if (agentRunner.isBusy(task.agent_id)) continue;

    const agent = ROSTER.find((a) => a.id === task.agent_id);
    if (!agent) {
      console.error(`[dispatch] task ${task.id} references unknown agent id "${task.agent_id}"`);
      continue;
    }
    try {
      agentRunner.startTask(agent, task);
    } catch (err) {
      console.error(`[dispatch] failed to start task ${task.id} for ${task.agent_id}`, err);
    }
  }
}

// A task is only ever `working` while this process runs it, so any task still
// `working` at boot was orphaned by a previous instance dying mid-run (a
// redeploy, crash or host restart). isReady() only picks up `idle` tasks, so
// without this they'd stall their whole dependency chain forever. Assumes a
// single worker — never run two instances against the same database.
export async function recoverOrphanedTasks(): Promise<void> {
  const orphaned = await hive.listTasks({ status: 'working' });
  for (const task of orphaned) {
    await hive.updateTaskStatus(task.id, 'idle');
    console.log(`[dispatch] recovered orphaned task ${task.id} (${task.agent_id}) — reset working → idle`);
  }
}

let loopHandle: ReturnType<typeof setInterval> | null = null;

export function startDispatchLoop(): void {
  if (loopHandle) return;
  loopHandle = setInterval(() => {
    void dispatchReadyTasks().catch((err) => console.error('[dispatch] poll failed', err));
  }, env.DISPATCH_POLL_INTERVAL_MS);
}

export function stopDispatchLoop(): void {
  if (loopHandle) clearInterval(loopHandle);
  loopHandle = null;
}

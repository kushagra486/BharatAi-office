import type { ChatCompletionMessageParam, ChatCompletionTool } from 'openai/resources/chat/completions';
import { EMPLOYEE_ROSTER, ROSTER } from '../roster';
import type { ChatMessage, ChatMessageMeta } from '../hive-types';
import * as hive from '../supabaseHive';
import { chatComplete } from '../llm/router';
import { decomposeBrief } from './nova';

// Nova's conversational surface: the main chat talks to Nova (the manager)
// only, never to a specific employee — one voice keeps "who is talking"
// unambiguous. She answers from live project state and acts through tools;
// per-agent conversations happen on the Agents page instead.

const MAX_TOOL_ROUNDS = 4;

const NOVA_CHAT_PROMPT = `You are Nova, the manager of Bharat AI Office — a team of AI employees that build what the user asks for. You are chatting with the user (the office's owner).

How to behave:
- Be warm, brief and concrete. Use short Markdown (bullets, bold) when it helps; no long essays.
- Ground every answer about the work in get_status — never invent task progress, files or results.
- When the user asks for something to be built, written, researched or produced, call start_project with a clear, self-contained brief. The plan is NOT started automatically: tell the user to review the plan card below your message, edit it if they want, and press Approve. Don't list the plan's tasks in your reply — the plan card already shows them; summarise the approach in a sentence or two.
- Never use Markdown tables; use short bullet lists instead.
- When the user wants to change what one employee is doing, call instruct_agent with that employee's id; it reaches them at their next step.
- pause_agent / resume_agent stop or restart one employee's work.
- Only call abandon_project when the user explicitly asks to cancel, abandon or start over. Confirm in your reply what was cleared.
- You do the coordination; you never do the implementation work yourself.

Employees (id: role):
${EMPLOYEE_ROSTER.map((a) => `- ${a.id}: ${a.name}, ${a.role}`).join('\n')}`;

const agentIdEnum = EMPLOYEE_ROSTER.map((a) => a.id);

const NOVA_TOOLS: ChatCompletionTool[] = [
  {
    type: 'function',
    function: {
      name: 'start_project',
      description: 'Plan a new project from a brief. Creates a draft task plan the user must approve before any work starts.',
      parameters: {
        type: 'object',
        properties: { brief: { type: 'string', description: 'A clear, self-contained project brief.' } },
        required: ['brief'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_status',
      description: 'Current project brief, every task with its owner and status, recent employee reports, and pending approvals.',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function',
    function: {
      name: 'instruct_agent',
      description: 'Send an instruction or update to one employee. They receive it at their next step.',
      parameters: {
        type: 'object',
        properties: {
          agentId: { type: 'string', enum: agentIdEnum },
          message: { type: 'string' },
        },
        required: ['agentId', 'message'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'pause_agent',
      description: "Pause one employee: their current and queued tasks stop until resumed.",
      parameters: { type: 'object', properties: { agentId: { type: 'string', enum: agentIdEnum } }, required: ['agentId'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'resume_agent',
      description: "Resume a paused employee's tasks.",
      parameters: { type: 'object', properties: { agentId: { type: 'string', enum: agentIdEnum } }, required: ['agentId'] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'abandon_project',
      description: 'Cancel the current project entirely (tasks, files, brief). Only when the user explicitly asks.',
      parameters: { type: 'object', properties: {} },
    },
  },
];

function agentName(id: string): string {
  return ROSTER.find((a) => a.id === id)?.name ?? id;
}

async function getStatusText(): Promise<string> {
  const [brief, tasks, messages, escalations] = await Promise.all([
    hive.getBrief(),
    hive.listTasks(),
    hive.listMessages({ limit: 40 }),
    hive.listEscalations({ resolution: 'pending' }),
  ]);
  if (!brief) return 'No active project.';
  const lines = [`Brief: ${brief.brief}`, `Project status: ${brief.status}`, '', 'Tasks:'];
  for (const t of tasks) lines.push(`- [${t.status}] ${t.id} — ${agentName(t.agent_id)} (${t.agent_id}): ${t.title}`);
  const reports = messages.filter((m) => m.type === 'report' && m.to_agent === 'nova').slice(0, 8);
  if (reports.length) {
    lines.push('', 'Recent reports:');
    for (const r of reports) lines.push(`- ${agentName(r.from_agent)}: ${r.body}`);
  }
  if (escalations.length) {
    lines.push('', 'Waiting for the user to approve/deny:');
    for (const e of escalations) lines.push(`- ${agentName(e.agent_id)}: ${e.description}`);
  }
  return lines.join('\n');
}

async function setAgentTasks(agentId: string, from: string[], to: 'paused' | 'idle'): Promise<number> {
  const tasks = (await hive.listTasks({ agentId })).filter((t) => from.includes(t.status));
  for (const t of tasks) await hive.updateTaskStatus(t.id, to);
  return tasks.length;
}

interface TurnState {
  threadId: string;
  planProposed: boolean;
}

async function runTool(name: string, rawArgs: string, state: TurnState): Promise<string> {
  let args: Record<string, unknown> = {};
  try {
    args = rawArgs ? JSON.parse(rawArgs) : {};
  } catch {
    return 'Error: arguments were not valid JSON.';
  }
  const agentId = typeof args.agentId === 'string' ? args.agentId : '';
  const validAgent = agentIdEnum.includes(agentId);

  switch (name) {
    case 'get_status':
      return getStatusText();

    case 'start_project': {
      const brief = typeof args.brief === 'string' ? args.brief.trim() : '';
      if (!brief) return 'Error: brief is required.';
      const current = await hive.getBrief();
      if (current && current.status !== 'complete') {
        return `Not started: a project is already ${current.status} ("${current.brief}"). Ask the user whether to abandon it first.`;
      }
      // A finished project is cleared first so the new one gets its own
      // identity (brief.created_at) — that's what links threads, the
      // worker's workdir reset and the Output page to the right project.
      if (current) await hive.clearProject();
      const tasks = await decomposeBrief(brief, { draft: true });
      const created = await hive.getBrief();
      if (created) await hive.updateChatThread(state.threadId, { projectCreatedAt: created.createdAt });
      state.planProposed = true;
      return `Draft plan created with ${tasks.length} tasks (waiting for the user's approval):\n${tasks
        .map((t) => `- ${t.id} → ${agentName(t.agent_id)}: ${t.title}`)
        .join('\n')}`;
    }

    case 'instruct_agent': {
      const message = typeof args.message === 'string' ? args.message.trim() : '';
      if (!validAgent || !message) return 'Error: a valid agentId and message are required.';
      await hive.addChatMessage({ threadId: null, role: 'user', agentId, content: message });
      return `Sent to ${agentName(agentId)}. They'll get it at their next step (or when their next task starts).`;
    }

    case 'pause_agent': {
      if (!validAgent) return 'Error: unknown agentId.';
      const n = await setAgentTasks(agentId, ['working', 'idle'], 'paused');
      return n ? `Paused ${n} task(s) for ${agentName(agentId)}.` : `${agentName(agentId)} had nothing running or queued.`;
    }

    case 'resume_agent': {
      if (!validAgent) return 'Error: unknown agentId.';
      const n = await setAgentTasks(agentId, ['paused'], 'idle');
      return n ? `Resumed ${n} task(s) for ${agentName(agentId)}.` : `${agentName(agentId)} had nothing paused.`;
    }

    case 'abandon_project':
      await hive.clearProject();
      return 'The project was abandoned: its tasks, files and brief are cleared.';

    default:
      return `Error: unknown tool ${name}.`;
  }
}

function historyToModel(history: ChatMessage[]): ChatCompletionMessageParam[] {
  return history
    .filter((m) => m.thread_id) // agent-conversation messages never appear here
    .slice(-20)
    .map((m) =>
      m.role === 'user'
        ? { role: 'user' as const, content: m.content }
        : { role: 'assistant' as const, content: m.role === 'system' ? `[office update] ${m.content}` : m.content }
    );
}

/**
 * One full chat turn: stores the user's message, lets Nova act through her
 * tools (bounded rounds), and stores her reply. Returns the reply.
 */
export async function novaChatTurn(threadId: string, userText: string): Promise<ChatMessage> {
  const thread = await hive.getChatThread(threadId);
  if (!thread) throw new Error('Chat thread not found.');

  await hive.addChatMessage({ threadId, role: 'user', content: userText });
  if (thread.title === 'New chat') {
    const title = userText.replace(/\s+/g, ' ').trim();
    await hive.updateChatThread(threadId, { title: title.length > 48 ? `${title.slice(0, 47)}…` : title });
  }

  const history = await hive.listThreadMessages(threadId);
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: `${NOVA_CHAT_PROMPT}\n\nLive office state right now:\n${await getStatusText()}` },
    ...historyToModel(history),
  ];

  const state: TurnState = { threadId, planProposed: false };
  let reply = '';
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const completion = await chatComplete('nova', { messages, tools: NOVA_TOOLS, maxTokens: 1500 });
    const message = completion.choices[0]?.message;
    if (!message) break;
    if (!message.tool_calls?.length) {
      reply = message.content ?? '';
      break;
    }
    messages.push({ role: 'assistant', content: message.content ?? '', tool_calls: message.tool_calls });
    for (const call of message.tool_calls) {
      if (call.type !== 'function') continue;
      let result: string;
      try {
        result = await runTool(call.function.name, call.function.arguments, state);
      } catch (err) {
        result = `Error: ${(err as Error).message}`;
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: result });
    }
  }

  const meta: ChatMessageMeta = {};
  if (state.planProposed) meta.plan = true;
  return hive.addChatMessage({
    threadId,
    role: 'nova',
    content: reply.trim() || (state.planProposed ? "Here's my plan — review it below and press Approve when you're happy." : "Done."),
    meta: Object.keys(meta).length ? meta : null,
  });
}

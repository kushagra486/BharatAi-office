import { NextResponse } from 'next/server';
import { EMPLOYEE_ROSTER } from '@bharat-ai-office/shared';
import { nova, supabaseHive } from '@bharat-ai-office/shared/server';
import { requireAuth } from '@/lib/apiAuth';
import { jsonNoStore } from '@/lib/noStoreJson';

export const dynamic = 'force-dynamic';

/**
 * Edits or approves Nova's draft plan.
 * { action: 'update', id, title?, description?, agentId? } | { action: 'remove', id } | { action: 'approve' }
 */
export async function POST(request: Request) {
  const unauthorized = await requireAuth(request);
  if (unauthorized) return unauthorized;

  const body = await request.json().catch(() => ({}));
  const action = body.action;

  if (action === 'approve') {
    try {
      return jsonNoStore({ started: await nova.approvePlan() });
    } catch (err) {
      return NextResponse.json({ error: (err as Error).message }, { status: 409 });
    }
  }

  const id = typeof body.id === 'string' ? body.id : '';
  const task = id ? await supabaseHive.getTask(id) : undefined;
  if (!task) return NextResponse.json({ error: 'task not found' }, { status: 404 });
  if (task.status !== 'draft') return NextResponse.json({ error: 'only tasks in a plan awaiting approval can be edited' }, { status: 409 });

  if (action === 'remove') {
    await supabaseHive.deleteDraftTask(id);
    return jsonNoStore({ ok: true });
  }

  if (action === 'update') {
    const fields: { title?: string; description?: string; agentId?: string } = {};
    if (typeof body.title === 'string' && body.title.trim()) fields.title = body.title.trim();
    if (typeof body.description === 'string') fields.description = body.description.trim();
    if (typeof body.agentId === 'string') {
      if (!EMPLOYEE_ROSTER.some((a) => a.id === body.agentId)) return NextResponse.json({ error: 'unknown agent' }, { status: 400 });
      fields.agentId = body.agentId;
    }
    return jsonNoStore(await supabaseHive.updateTask(id, fields));
  }

  return NextResponse.json({ error: 'unknown action' }, { status: 400 });
}

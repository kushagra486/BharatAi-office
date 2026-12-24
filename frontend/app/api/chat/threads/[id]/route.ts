import { NextResponse } from 'next/server';
import { supabaseHive } from '@bharat-ai-office/shared/server';
import { requireAuth } from '@/lib/apiAuth';
import { jsonNoStore } from '@/lib/noStoreJson';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const unauthorized = await requireAuth(request);
  if (unauthorized) return unauthorized;
  const thread = await supabaseHive.getChatThread(params.id);
  if (!thread) return NextResponse.json({ error: 'thread not found' }, { status: 404 });
  return jsonNoStore({ thread, messages: await supabaseHive.listThreadMessages(params.id) });
}

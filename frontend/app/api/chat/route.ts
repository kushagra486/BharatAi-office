import { NextResponse } from 'next/server';
import { novaChat, supabaseHive } from '@bharat-ai-office/shared/server';
import { requireAuth } from '@/lib/apiAuth';
import { jsonNoStore } from '@/lib/noStoreJson';

export const dynamic = 'force-dynamic';
// One turn can include planning a whole project (an LLM decomposition call)
// on top of Nova's own reply — more than the default function timeout.
export const maxDuration = 60;

/** Sends a message to Nova. Creates a new thread when none is given; returns the thread and Nova's reply. */
export async function POST(request: Request) {
  const unauthorized = await requireAuth(request);
  if (unauthorized) return unauthorized;

  const body = await request.json().catch(() => ({}));
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content) return NextResponse.json({ error: 'content is required' }, { status: 400 });
  if (content.length > 8000) return NextResponse.json({ error: 'message is too long' }, { status: 400 });

  let threadId = typeof body.threadId === 'string' ? body.threadId : '';
  if (!threadId) threadId = (await supabaseHive.createChatThread()).id;

  try {
    const reply = await novaChat.novaChatTurn(threadId, content);
    return jsonNoStore({ threadId, reply });
  } catch (err) {
    // The user's message is already saved; surface the failure in the thread too so it isn't silently lost.
    const message = (err as Error).message;
    await supabaseHive
      .addChatMessage({ threadId, role: 'system', content: `Nova couldn't reply: ${message}` })
      .catch(() => undefined);
    return NextResponse.json({ error: message, threadId }, { status: 502 });
  }
}

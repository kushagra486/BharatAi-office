'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ChatMessage, ChatThread } from '@bharat-ai-office/shared';
import { getChatThread } from '@/lib/daemonApi';
import { getSupabaseClient } from '@/lib/supabaseClient';

/**
 * One thread's messages, kept live: Nova's replies arrive through the send
 * request, but stall alerts and QA results are posted by the worker/cron
 * while you're looking, so new rows also stream in over Realtime.
 */
export function useChatThread(threadId: string | undefined) {
  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(Boolean(threadId));
  const [notFound, setNotFound] = useState(false);

  const reload = useCallback(async () => {
    if (!threadId) return;
    try {
      const data = await getChatThread(threadId);
      setThread(data.thread);
      setMessages(data.messages);
      setNotFound(false);
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [threadId]);

  useEffect(() => {
    if (!threadId) {
      setThread(null);
      setMessages([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void reload();
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`chat-${threadId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${threadId}` },
        (payload) => {
          const row = payload.new as ChatMessage;
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [threadId, reload]);

  return { thread, messages, loading, notFound, reload };
}

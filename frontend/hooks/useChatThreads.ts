'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ChatThread } from '@bharat-ai-office/shared';
import { listChatThreads } from '@/lib/daemonApi';
import { getSupabaseClient } from '@/lib/supabaseClient';

/** Chat threads for the sidebar, newest activity first, kept live via Realtime. */
export function useChatThreads(): { threads: ChatThread[]; refresh: () => void } {
  const [threads, setThreads] = useState<ChatThread[]>([]);

  const refresh = useCallback(() => {
    listChatThreads()
      .then(setThreads)
      .catch((err) => console.error('failed to load chat threads', err));
  }, []);

  useEffect(() => {
    refresh();
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel('chat-threads')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_threads' }, refresh)
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refresh]);

  return { threads, refresh };
}

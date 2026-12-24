'use client';

import { useMemo } from 'react';
import { useHiveSocket } from '@/hooks/useHiveSocket';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { HudBar } from '@/components/office/HudBar';
import { AppShell } from '@/components/shell/AppShell';
import { ChatView } from './ChatView';

const SESSION_ID = 'OFFICE-001';

export function ChatPage({ threadId }: { threadId?: string }) {
  const { ready } = useAuthGuard();
  const { connected, agents, tasks, escalations, brief } = useHiveSocket();
  const pendingApprovals = useMemo(() => escalations.filter((e) => e.resolution === 'pending').length, [escalations]);

  if (!ready) return null;

  return (
    <AppShell>
      <main className="flex h-screen flex-col bg-void">
        <HudBar sessionId={SESSION_ID} connected={connected} pendingApprovals={pendingApprovals} />
        <ChatView threadId={threadId} agents={agents} tasks={tasks} brief={brief} escalations={escalations} />
      </main>
    </AppShell>
  );
}

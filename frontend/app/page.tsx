'use client';

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useHiveSocket } from '@/hooks/useHiveSocket';
import { useLlmUsage } from '@/hooks/useLlmUsage';
import { useAuthGuard } from '@/hooks/useAuthGuard';
import { abandonProject, approveEscalation, denyEscalation, submitBrief } from '@/lib/daemonApi';
import { HudBar } from '@/components/office/HudBar';
import { AppShell } from '@/components/shell/AppShell';
import { BriefStrip } from '@/components/office/BriefStrip';
import { ApprovalsDock } from '@/components/office/ApprovalsDock';
import { MemoryRecallPanel } from '@/components/office/MemoryRecallPanel';
import { EmployeeSidePanel } from '@/components/office/EmployeeSidePanel';
import { TeamRoster } from '@/components/office/TeamRoster';
import { TeamActivity } from '@/components/office/TeamActivity';

// Real-time 3D office floor — a Three.js scene with the team's actual 3D
// character models and CC0 furniture props (see components/office-3d/).
// Client-only: it owns a WebGLRenderer, so it's kept out of the server render.
const OfficeFloor3D = dynamic(() => import('@/components/office-3d/OfficeFloor3D').then((m) => m.OfficeFloor3D), {
  ssr: false,
});

const SESSION_ID = 'OFFICE-001';

export default function Home() {
  const { ready } = useAuthGuard();
  const { connected, agents, tasks, messages, escalations, brief, agentOutputByAgent } = useHiveSocket();
  const usage = useLlmUsage();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [recallOpen, setRecallOpen] = useState(false);

  const selectedAgent = useMemo(() => agents.find((a) => a.id === selectedAgentId) ?? null, [agents, selectedAgentId]);
  const pendingApprovals = useMemo(() => escalations.filter((e) => e.resolution === 'pending').length, [escalations]);

  // The resulting escalation:resolved event comes back over the socket, so
  // no local optimistic update is needed here.
  function handleApprove(id: number) {
    approveEscalation(id).catch((err) => console.error('failed to approve escalation', id, err));
  }
  function handleDeny(id: number) {
    denyEscalation(id).catch((err) => console.error('failed to deny escalation', id, err));
  }

  if (!ready) return null;

  return (
    <AppShell>
    <main className="flex min-h-screen flex-col bg-void">
      <HudBar
        sessionId={SESSION_ID}
        connected={connected}
        pendingApprovals={pendingApprovals}
        onOpenRecall={() => setRecallOpen(true)}
        onOpenApprovals={() => document.getElementById('approvals-dock')?.scrollIntoView({ behavior: 'smooth' })}
      />
      <BriefStrip brief={brief} onSubmitBrief={submitBrief} onAbandonProject={abandonProject} />

      <div className="flex flex-none flex-col overflow-hidden lg:flex-1">
        {/* Stacked on mobile (floor on top, roster below, both full-width) — side by side only from `lg` up, matching TeamRoster's own responsive width/border. Below `lg` the roster isn't hidden anymore (it used to be), so every agent's status/job-suggestion/tokens/model is reachable on a phone without switching pages. */}
        <div className="flex flex-col overflow-hidden lg:flex-1 lg:flex-row">
          <div className="flex flex-1 flex-col p-4">
            <OfficeFloor3D agents={agents} tasks={tasks} messages={messages} usage={usage} onSelectAgent={setSelectedAgentId} />
          </div>
          <TeamRoster agents={agents} tasks={tasks} usage={usage} selectedAgentId={selectedAgentId} onSelectAgent={setSelectedAgentId} />
        </div>
        <TeamActivity messages={messages} />
      </div>

      <div id="approvals-dock">
        <ApprovalsDock escalations={escalations} onApprove={handleApprove} onDeny={handleDeny} />
      </div>

      <MemoryRecallPanel open={recallOpen} onClose={() => setRecallOpen(false)} />

      <EmployeeSidePanel
        agent={selectedAgent}
        tasks={tasks}
        messages={messages}
        terminalBuffer={selectedAgent ? agentOutputByAgent[selectedAgent.id] ?? '' : ''}
        usage={selectedAgent ? usage[selectedAgent.id] : undefined}
        onClose={() => setSelectedAgentId(null)}
      />
    </main>
    </AppShell>
  );
}

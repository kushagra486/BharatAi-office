'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/components/shell/AppShell';
import { HudBar } from '@/components/office/HudBar';
import { Button } from '@/components/ui/Button';
import { clearToken, getToken, setToken } from '@/lib/authToken';
import { KEY_PROVIDERS, type KeyProviderId } from '@/lib/providerKeys';

type Phase = 'loading' | 'setup' | 'login' | 'ready';

interface KeyRow {
  provider: KeyProviderId;
  source: 'vault' | 'env' | 'none';
  last4: string | null;
  status: 'unchecked' | 'ok' | 'invalid' | 'error' | null;
  statusDetail: string | null;
  checkedAt: string | null;
}

// Own fetch helper rather than lib/daemonApi: a 401 here means "show the
// owner login on this page", not "bounce to the whole-office login".
async function api<T>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> {
  const token = getToken();
  const res = await fetch(path, {
    ...init,
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

const STATUS_STYLE: Record<string, { label: string; className: string }> = {
  ok: { label: 'Working', className: 'border-[#4ADE80]/40 bg-[#4ADE80]/10 text-[#4ADE80]' },
  invalid: { label: 'Rejected', className: 'border-magenta/40 bg-magenta/10 text-magenta' },
  error: { label: 'Check failed', className: 'border-amber/40 bg-amber/10 text-amber' },
  unchecked: { label: 'Not checked yet', className: 'border-line bg-line/30 text-ink-muted' },
};

function timeAgo(iso: string | null): string {
  if (!iso) return '';
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  return hours < 24 ? `${hours} h ago` : `${Math.round(hours / 24)} d ago`;
}

function OwnerForm({ mode, onDone }: { mode: 'setup' | 'login'; onDone: () => void }) {
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res =
      mode === 'setup'
        ? await api<{ token?: string; error?: string }>('/api/keys/owner', { method: 'POST', body: JSON.stringify({ setupCode: code, password }) })
        : await api<{ token?: string; error?: string }>('/api/login', { method: 'POST', body: JSON.stringify({ password }) });
    setBusy(false);
    if (res.ok && res.data.token) {
      setToken(res.data.token);
      onDone();
    } else {
      setError(res.data.error && mode === 'setup' ? res.data.error : 'Incorrect password.');
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-10 w-full max-w-sm rounded-2xl border border-line bg-surface p-6 shadow-elevated">
      <h2 className="text-base font-semibold text-ink">{mode === 'setup' ? 'Set your owner password' : 'Owner sign-in'}</h2>
      <p className="mt-1 text-[13px] text-ink-muted">
        {mode === 'setup'
          ? 'One time only. Enter the setup code you were given, then choose a password (10+ characters). Only you will be able to open this page.'
          : 'Your API keys are protected. Sign in with your owner password.'}
      </p>
      {mode === 'setup' && (
        <>
          <label htmlFor="setup-code" className="mt-4 block text-[12px] font-medium text-ink-muted">
            Setup code
          </label>
          <input
            id="setup-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            className="mt-1 w-full rounded-xl border border-line bg-void px-3 py-2.5 font-mono text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-violet/50"
          />
        </>
      )}
      <label htmlFor="owner-password" className="mt-4 block text-[12px] font-medium text-ink-muted">
        {mode === 'setup' ? 'New password' : 'Password'}
      </label>
      <input
        id="owner-password"
        type="password"
        autoFocus={mode === 'login'}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
        className="mt-1 w-full rounded-xl border border-line bg-void px-3 py-2.5 text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-violet/50"
      />
      {error && (
        <p role="alert" className="mt-3 text-[13px] text-magenta">
          {error}
        </p>
      )}
      <Button type="submit" tone="violet" className="mt-5 w-full" disabled={busy || !password || (mode === 'setup' && !code)}>
        {busy ? 'Please wait…' : mode === 'setup' ? 'Set password' : 'Sign in'}
      </Button>
    </form>
  );
}

function KeyCard({ row, onChanged }: { row: KeyRow; onChanged: () => void }) {
  const meta = KEY_PROVIDERS.find((p) => p.id === row.provider)!;
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState<null | 'save' | 'test' | 'remove'>(null);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'bad' } | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy('save');
    setMessage(null);
    const res = await api<{ status?: string; detail?: string; error?: string }>('/api/keys', {
      method: 'PUT',
      body: JSON.stringify({ provider: row.provider, key: value }),
    });
    setBusy(null);
    if (!res.ok) {
      setMessage({ text: res.data.error ?? 'Could not save the key.', tone: 'bad' });
      return;
    }
    setValue('');
    setMessage({ text: `Saved. ${res.data.detail ?? ''}`, tone: res.data.status === 'ok' ? 'ok' : 'bad' });
    onChanged();
  }

  async function test() {
    setBusy('test');
    setMessage(null);
    const res = await api<{ status?: string; detail?: string; error?: string }>('/api/keys/test', {
      method: 'POST',
      body: JSON.stringify({ provider: row.provider }),
    });
    setBusy(null);
    setMessage({ text: res.data.detail ?? res.data.error ?? 'Test failed.', tone: res.ok && res.data.status === 'ok' ? 'ok' : 'bad' });
    onChanged();
  }

  async function remove() {
    if (!window.confirm(`Remove the saved ${meta.label} key?`)) return;
    setBusy('remove');
    await api(`/api/keys?provider=${row.provider}`, { method: 'DELETE' });
    setBusy(null);
    setMessage(null);
    onChanged();
  }

  const status = row.source === 'vault' ? STATUS_STYLE[row.status ?? 'unchecked'] : null;

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-ink">{meta.label}</h2>
          <p className="mt-0.5 text-[12px] text-ink-muted">{meta.note}</p>
        </div>
        <div className="flex items-center gap-2">
          {row.source === 'vault' && <span className="font-mono text-[12px] text-ink-muted">••••{row.last4}</span>}
          {row.source === 'env' && (
            <span className="rounded-full border border-line px-2.5 py-0.5 text-[11px] text-ink-muted">Using the Vercel env var</span>
          )}
          {row.source === 'none' && (
            <span className="rounded-full border border-amber/40 bg-amber/10 px-2.5 py-0.5 text-[11px] text-amber">No key</span>
          )}
          {status && <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}>{status.label}</span>}
        </div>
      </div>

      {row.source === 'vault' && row.statusDetail && (
        <p className="mt-2 text-[12px] text-ink-faint">
          {row.statusDetail}
          {row.checkedAt && ` · checked ${timeAgo(row.checkedAt)}`}
        </p>
      )}

      <form onSubmit={save} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor={`key-${row.provider}`} className="sr-only">
          New {meta.label} key
        </label>
        <input
          id={`key-${row.provider}`}
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={row.source === 'none' ? `Paste your ${meta.label} key` : `Paste a new ${meta.label} key to replace it`}
          autoComplete="off"
          spellCheck={false}
          className="min-h-11 flex-1 rounded-xl border border-line bg-void px-3 font-mono text-[13px] text-ink outline-none placeholder:font-sans placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-violet/50"
        />
        <Button type="submit" tone="violet" disabled={!value.trim() || busy !== null}>
          {busy === 'save' ? 'Saving & testing…' : 'Save'}
        </Button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {row.source !== 'none' && (
          <Button type="button" variant="secondary" tone="cyan" size="sm" onClick={test} disabled={busy !== null}>
            {busy === 'test' ? 'Testing…' : 'Test'}
          </Button>
        )}
        {row.source === 'vault' && (
          <Button type="button" variant="ghost" tone="magenta" size="sm" onClick={remove} disabled={busy !== null}>
            Remove
          </Button>
        )}
        <a href={meta.getUrl} target="_blank" rel="noreferrer" className="ml-auto text-[12px] text-violet underline-offset-2 hover:underline">
          Get a {meta.label} key ↗
        </a>
      </div>

      {message && (
        <p role="status" className={`mt-3 text-[13px] ${message.tone === 'ok' ? 'text-[#4ADE80]' : 'text-magenta'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}

export default function KeysPage() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [rows, setRows] = useState<KeyRow[]>([]);

  const refresh = useCallback(async () => {
    const res = await api<{ keys?: KeyRow[]; error?: string }>('/api/keys');
    if (res.ok && res.data.keys) {
      setRows(res.data.keys);
      setPhase('ready');
    } else if (res.status === 403 && res.data.error === 'owner_not_set') {
      setPhase('setup');
    } else {
      setPhase('login');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AppShell>
      <main className="flex min-h-screen flex-col bg-void">
        <HudBar sessionId="OFFICE-001" connected />
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-lg font-semibold text-ink">API keys</h1>
              <p className="mt-0.5 text-[13px] text-ink-muted">
                Paste a key once. It is stored encrypted and used by the website and the worker within a minute — no Vercel, no redeploy.
              </p>
            </div>
            {phase === 'ready' && (
              <Button
                type="button"
                variant="ghost"
                tone="neutral"
                size="sm"
                onClick={() => {
                  clearToken();
                  setPhase('login');
                }}
              >
                Sign out
              </Button>
            )}
          </div>

          {phase === 'setup' && <OwnerForm mode="setup" onDone={refresh} />}
          {phase === 'login' && <OwnerForm mode="login" onDone={refresh} />}
          {phase === 'ready' && rows.map((row) => <KeyCard key={row.provider} row={row} onChanged={refresh} />)}
          {phase === 'ready' && (
            <p className="text-[12px] text-ink-faint">
              Keys are never shown again after saving — only their last 4 characters. Saved keys are re-checked once a day, and a key a provider rejects during real work turns red here straight away.
            </p>
          )}
        </div>
      </main>
    </AppShell>
  );
}

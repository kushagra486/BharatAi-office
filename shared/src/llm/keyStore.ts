import { db } from '../supabaseHive';
import { PROVIDERS, type ProviderId } from './providers';

// Provider API keys saved from the Keys page live encrypted in Supabase
// Vault (see the provider_key_* SQL functions). Both the Vercel API routes
// and the worker read them here, so a key saved once is picked up
// everywhere within CACHE_TTL_MS — no redeploy. A key set in the process
// environment (Vercel env var / worker env) is the fallback, so nothing
// breaks for setups that still use env vars.

const CACHE_TTL_MS = 60_000;

let cache = new Map<ProviderId, string>();
let loadedAt = 0;
let inflight: Promise<void> | null = null;

export type KeyStatus = 'unchecked' | 'ok' | 'invalid' | 'error';
export type KeySource = 'vault' | 'env' | 'none';

async function load(): Promise<void> {
  const { data, error } = await db().rpc('provider_key_get_all');
  if (error) throw new Error(error.message);
  const next = new Map<ProviderId, string>();
  for (const row of (data ?? []) as { provider: ProviderId; secret: string }[]) {
    if (row.secret) next.set(row.provider, row.secret);
  }
  cache = next;
  loadedAt = Date.now();
}

/** Refreshes the cached keys if they are older than a minute. Never throws: on a read failure the old cache and env vars keep working. */
export async function ensureKeysFresh(force = false): Promise<void> {
  if (!force && Date.now() - loadedAt < CACHE_TTL_MS) return;
  inflight ??= load()
    .catch((err) => {
      loadedAt = Date.now(); // don't hammer the DB on every call while it's failing
      console.error('[keyStore] could not load saved keys, using env vars', err instanceof Error ? err.message : err);
    })
    .finally(() => {
      inflight = null;
    });
  await inflight;
}

/** The key to use for a provider: the one saved on the Keys page, else the env var. */
export function getProviderKey(provider: ProviderId): string | undefined {
  return cache.get(provider) || process.env[PROVIDERS[provider].apiKeyEnv] || undefined;
}

export function keySource(provider: ProviderId): KeySource {
  if (cache.get(provider)) return 'vault';
  if (process.env[PROVIDERS[provider].apiKeyEnv]) return 'env';
  return 'none';
}

export async function saveProviderKey(provider: ProviderId, secret: string): Promise<void> {
  const { error } = await db().rpc('provider_key_set', { p_provider: provider, p_secret: secret, p_last4: secret.slice(-4) });
  if (error) throw new Error(error.message);
  await ensureKeysFresh(true);
}

export async function deleteProviderKey(provider: ProviderId): Promise<void> {
  const { error } = await db().rpc('provider_key_delete', { p_provider: provider });
  if (error) throw new Error(error.message);
  await ensureKeysFresh(true);
}

export interface SavedKeyMeta {
  provider: ProviderId;
  last4: string;
  status: KeyStatus;
  status_detail: string | null;
  checked_at: string | null;
  updated_at: string;
}

export async function listSavedKeys(): Promise<SavedKeyMeta[]> {
  const { data, error } = await db().from('provider_keys').select('provider,last4,status,status_detail,checked_at,updated_at');
  if (error) throw new Error(error.message);
  return (data ?? []) as SavedKeyMeta[];
}

/** Records a check result for a saved key (no-op for env-only keys, which have no row). */
export async function setKeyStatus(provider: ProviderId, status: KeyStatus, detail: string | null): Promise<void> {
  await db()
    .from('provider_keys')
    .update({ status, status_detail: detail?.slice(0, 300) ?? null, checked_at: new Date().toISOString() })
    .eq('provider', provider);
}

// --- testing a key ---------------------------------------------------------

// A cheap authenticated request per provider. Several providers serve their
// model list without auth, so each test hits an endpoint that genuinely
// rejects a bad key.
function testRequest(provider: ProviderId, key: string): { url: string; init: RequestInit } {
  const auth = { Authorization: `Bearer ${key}` };
  switch (provider) {
    case 'openrouter':
      return { url: 'https://openrouter.ai/api/v1/key', init: { headers: auth } };
    case 'huggingface':
      return { url: 'https://huggingface.co/api/whoami-v2', init: { headers: auth } };
    case 'nvidia':
      return {
        url: `${PROVIDERS.nvidia.baseURL}/chat/completions`,
        init: {
          method: 'POST',
          headers: { ...auth, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'meta/llama-3.1-8b-instruct', messages: [{ role: 'user', content: 'hi' }], max_tokens: 1 }),
        },
      };
    default:
      return { url: `${PROVIDERS[provider].baseURL.replace(/\/$/, '')}/models`, init: { headers: auth } };
  }
}

export interface KeyTestResult {
  status: Exclude<KeyStatus, 'unchecked'>;
  detail: string;
}

/** Tests a key against its provider. Never returns or logs the key itself. */
export async function testKey(provider: ProviderId, key: string): Promise<KeyTestResult> {
  const { url, init } = testRequest(provider, key);
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
    if (res.ok) return { status: 'ok', detail: 'Working' };
    if (res.status === 401 || res.status === 403) return { status: 'invalid', detail: `Rejected by ${provider} (HTTP ${res.status}) — create a new key` };
    if (res.status === 429) return { status: 'ok', detail: 'Working, but currently rate-limited' };
    return { status: 'error', detail: `${provider} answered HTTP ${res.status}` };
  } catch (err) {
    return { status: 'error', detail: `Could not reach ${provider}: ${err instanceof Error ? err.message : String(err)}` };
  }
}

/** Tests whichever key is in use for a provider and records the result. */
export async function testProvider(provider: ProviderId): Promise<KeyTestResult | null> {
  await ensureKeysFresh();
  const key = getProviderKey(provider);
  if (!key) return null;
  const result = await testKey(provider, key);
  if (keySource(provider) === 'vault') await setKeyStatus(provider, result.status, result.detail);
  return result;
}

/** Daily health check for saved keys, run from the nova-tick cron; only re-tests keys not checked in the last 24h. */
export async function checkSavedKeysDaily(): Promise<void> {
  const saved = await listSavedKeys();
  const dayAgo = Date.now() - 24 * 60 * 60_000;
  for (const meta of saved) {
    if (meta.checked_at && new Date(meta.checked_at).getTime() > dayAgo) continue;
    await testProvider(meta.provider);
  }
}

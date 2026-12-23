import { keyStore } from '@bharat-ai-office/shared/server';
import { requireOwner } from '@/lib/apiAuth';
import { jsonNoStore } from '@/lib/noStoreJson';
import { KEY_PROVIDERS, isKeyProvider } from '@/lib/providerKeys';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** Masked status of every provider key. Never returns a key value. */
export async function GET(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  await keyStore.ensureKeysFresh(true);
  const saved = await keyStore.listSavedKeys();
  return jsonNoStore({
    keys: KEY_PROVIDERS.map((p) => {
      const meta = saved.find((s) => s.provider === p.id);
      return {
        provider: p.id,
        source: keyStore.keySource(p.id),
        last4: meta?.last4 ?? null,
        status: meta?.status ?? null,
        statusDetail: meta?.status_detail ?? null,
        checkedAt: meta?.checked_at ?? null,
        updatedAt: meta?.updated_at ?? null,
      };
    }),
  });
}

/** Saves (or replaces) a key, tests it straight away, and records the result. */
export async function PUT(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  const provider = body?.provider;
  const key = typeof body?.key === 'string' ? body.key.trim() : '';
  if (!isKeyProvider(provider)) return jsonNoStore({ error: 'unknown provider' }, { status: 400 });
  if (key.length < 8 || key.length > 500 || /\s/.test(key)) {
    return jsonNoStore({ error: 'That does not look like an API key (no spaces, 8–500 characters).' }, { status: 400 });
  }
  const test = await keyStore.testKey(provider, key);
  await keyStore.saveProviderKey(provider, key);
  await keyStore.setKeyStatus(provider, test.status, test.detail);
  return jsonNoStore({ ok: true, status: test.status, detail: test.detail });
}

/** Removes a saved key (the env var, if any, takes over again). */
export async function DELETE(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const provider = new URL(request.url).searchParams.get('provider');
  if (!isKeyProvider(provider)) return jsonNoStore({ error: 'unknown provider' }, { status: 400 });
  await keyStore.deleteProviderKey(provider);
  return jsonNoStore({ ok: true });
}

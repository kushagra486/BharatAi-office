import { keyStore } from '@bharat-ai-office/shared/server';
import { requireOwner } from '@/lib/apiAuth';
import { jsonNoStore } from '@/lib/noStoreJson';
import { isKeyProvider } from '@/lib/providerKeys';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** Tests whichever key is in use for a provider (saved or env). */
export async function POST(request: Request) {
  const denied = await requireOwner(request);
  if (denied) return denied;
  const body = await request.json().catch(() => ({}));
  if (!isKeyProvider(body?.provider)) return jsonNoStore({ error: 'unknown provider' }, { status: 400 });
  const result = await keyStore.testProvider(body.provider);
  if (!result) return jsonNoStore({ error: 'No key set for this provider yet.' }, { status: 404 });
  return jsonNoStore(result);
}

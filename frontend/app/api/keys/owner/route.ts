import { auth } from '@bharat-ai-office/shared/server';
import { jsonNoStore } from '@/lib/noStoreJson';

export const dynamic = 'force-dynamic';

/** Public: only says whether an owner password exists yet, so the Keys page knows to show setup or login. */
export async function GET() {
  return jsonNoStore({ ownerSet: await auth.ownerPasswordSet() });
}

const SETUP_ERRORS: Record<string, { status: number; error: string }> = {
  already_set: { status: 409, error: 'An owner password is already set. Sign in instead.' },
  bad_code: { status: 403, error: 'That setup code is wrong or has expired.' },
  weak_password: { status: 400, error: 'Use at least 10 characters.' },
};

/** First-time setup: setup code + new password. Signs the owner straight in. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const code = typeof body?.setupCode === 'string' ? body.setupCode : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const result = await auth.setOwnerPassword(code, password);
  if (result !== 'ok') return jsonNoStore({ error: SETUP_ERRORS[result].error }, { status: SETUP_ERRORS[result].status });
  const token = await auth.login(password);
  return jsonNoStore({ token });
}

import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { db } from './supabaseHive';

// A single shared-password gate, not multi-user accounts — this stays a
// local-first, single-operator tool (PRD §3 non-goals). Session tokens live
// in Postgres (the `sessions` table) rather than in-memory, because
// serverless functions are stateless per-invocation — an in-memory Map
// (the original daemon/src/auth/auth.ts design) wouldn't reliably survive
// between the login call and the next request once this runs as a Next.js
// API route instead of one long-lived daemon process.
const TOKEN_TTL_MS = 7 * 24 * 60 * 60_000;

export function isAuthEnabled(): boolean {
  return (process.env.APP_PASSWORD ?? '').length > 0;
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) {
    timingSafeEqual(bufA, bufA);
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

// --- owner password (Keys page) ---------------------------------------------
// The Keys page always needs a login, even when APP_PASSWORD (the optional
// whole-office lock) isn't set. Its password is stored hashed in the
// owner_auth table and is set once with a single-use setup code, so a
// stranger who finds the site first can't claim it.

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  return timingSafeEqual(Buffer.from(hash, 'hex'), scryptSync(password, salt, 64));
}

async function ownerRow(): Promise<{ password_hash: string | null; setup_code_hash: string | null; setup_code_expires_at: string | null } | null> {
  const { data, error } = await db().from('owner_auth').select('password_hash,setup_code_hash,setup_code_expires_at').eq('id', true).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Whether an owner password exists (APP_PASSWORD or one set on the Keys page). */
export async function ownerPasswordSet(): Promise<boolean> {
  if (isAuthEnabled()) return true;
  return Boolean((await ownerRow())?.password_hash);
}

export type SetupResult = 'ok' | 'already_set' | 'bad_code' | 'weak_password';

/** First-time setup: trades a valid, unexpired single-use setup code for an owner password. */
export async function setOwnerPassword(setupCode: string, password: string): Promise<SetupResult> {
  if (await ownerPasswordSet()) return 'already_set';
  if (password.length < 10) return 'weak_password';
  const row = await ownerRow();
  const expected = row?.setup_code_hash;
  const expires = row?.setup_code_expires_at ? new Date(row.setup_code_expires_at).getTime() : 0;
  const given = createHash('sha256').update(setupCode.trim()).digest('hex');
  if (!expected || expires <= Date.now() || !constantTimeEquals(given, expected)) return 'bad_code';
  const { error } = await db()
    .from('owner_auth')
    .update({ password_hash: hashPassword(password), setup_code_hash: null, setup_code_expires_at: null, updated_at: new Date().toISOString() })
    .eq('id', true);
  if (error) throw new Error(error.message);
  return 'ok';
}

async function passwordMatches(password: string): Promise<boolean> {
  if (isAuthEnabled() && constantTimeEquals(password, process.env.APP_PASSWORD ?? '')) return true;
  const stored = (await ownerRow())?.password_hash;
  return Boolean(stored && verifyPassword(password, stored));
}

/** Strict session check that never short-circuits — for owner-only routes like the Keys page. */
export async function isValidSession(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const { data } = await db().from('sessions').select('expires_at').eq('token', token).maybeSingle();
  return Boolean(data && new Date(data.expires_at).getTime() > Date.now());
}

/** Verifies `password` against APP_PASSWORD or the owner password and, if it matches, issues a new session token. */
export async function login(password: string): Promise<string | null> {
  if (!password || !(await passwordMatches(password))) return null;

  await db().from('sessions').delete().lt('expires_at', new Date().toISOString()); // lazy prune, same as before
  const token = randomBytes(32).toString('hex');
  const { error } = await db()
    .from('sessions')
    .insert({ token, expires_at: new Date(Date.now() + TOKEN_TTL_MS).toISOString() });
  if (error) throw new Error(error.message);
  return token;
}

export async function logout(token: string): Promise<void> {
  await db().from('sessions').delete().eq('token', token);
}

export async function isValidToken(token: string | undefined | null): Promise<boolean> {
  if (!isAuthEnabled()) return true; // no password configured -> nothing to gate
  if (!token) return false;
  const { data } = await db().from('sessions').select('expires_at').eq('token', token).maybeSingle();
  if (!data) return false;
  if (new Date(data.expires_at).getTime() <= Date.now()) {
    await db().from('sessions').delete().eq('token', token);
    return false;
  }
  return true;
}

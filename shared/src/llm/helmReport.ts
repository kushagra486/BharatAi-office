// Reports LLM usage to the Helm dashboard. No dependencies; never throws; bounded to ~1.5 s;
// does nothing unless HELM_KEY is set. Sends only counts, model names, timings and error text,
// never prompts, replies or API keys.
const HELM_URL = 'https://helm-kushagra486s-projects.vercel.app';
const APP = 'Bharat AI Office';

export interface HelmUsage {
  service: string;
  model: string;
  keyName: string;
  tokensIn?: number;
  tokensOut?: number;
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

export async function reportHelmUsage(usage: HelmUsage): Promise<void> {
  const key = process.env.HELM_KEY;
  if (!key) return;
  try {
    await fetch(`${HELM_URL}/api/report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-helm-key': key },
      body: JSON.stringify({ app: APP, kind: 'usage', ...usage }),
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    /* reporting must never break the app */
  }
}

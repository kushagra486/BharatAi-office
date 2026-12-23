import OpenAI from 'openai';
import { getProviderKey } from './keyStore';

// All providers expose (or offer a compatibility shim for) an OpenAI-style
// chat completions API, so one client class serves all of them — just a
// different baseURL/apiKey per provider. This is the "one interface, many
// models" abstraction the multi-provider migration is built around.
export type ProviderId = 'nvidia' | 'groq' | 'openrouter' | 'gemini' | 'huggingface';

interface ProviderConfig {
  baseURL: string;
  apiKeyEnv: 'NVIDIA_API_KEY' | 'GROQ_API_KEY' | 'OPENROUTER_API_KEY' | 'GEMINI_API_KEY' | 'HUGGINGFACE_API_KEY';
  defaultHeaders?: Record<string, string>;
}

export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  nvidia: {
    baseURL: 'https://integrate.api.nvidia.com/v1',
    apiKeyEnv: 'NVIDIA_API_KEY',
  },
  groq: {
    baseURL: 'https://api.groq.com/openai/v1',
    apiKeyEnv: 'GROQ_API_KEY',
  },
  openrouter: {
    baseURL: 'https://openrouter.ai/api/v1',
    apiKeyEnv: 'OPENROUTER_API_KEY',
    // Optional but recommended by OpenRouter for attribution/rate-limit tiering.
    defaultHeaders: {
      'HTTP-Referer': 'https://github.com/kushagra486/BharatAi-office',
      'X-Title': 'Bharat AI Office',
    },
  },
  // Google's OpenAI-compatibility shim — the trailing /openai/ segment maps
  // the OpenAI wire format onto Gemini's own API. Verified live (real tool
  // calls via tool_choice: 'required') on gemini-flash-latest before this
  // was added to a pool — see assignments.ts.
  gemini: {
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    apiKeyEnv: 'GEMINI_API_KEY',
  },
  // Hugging Face's Inference Providers router — NOT the `transformers`
  // Python library (that runs weights locally on a GPU and has nothing to
  // do with this OpenAI-compatible HTTP API). Verified live the same way.
  huggingface: {
    baseURL: 'https://router.huggingface.co/v1',
    apiKeyEnv: 'HUGGINGFACE_API_KEY',
  },
};

// Keys come from the Keys page (Supabase Vault) first, then env vars — see
// keyStore.ts. Callers refresh that cache with ensureKeysFresh() before
// routing (router.ts does this).
const clients = new Map<ProviderId, { key: string; client: OpenAI }>();

export function isProviderConfigured(provider: ProviderId): boolean {
  return Boolean(getProviderKey(provider));
}

/** Lazily constructs one OpenAI client per provider, rebuilt when its key changes. */
export function getClient(provider: ProviderId): OpenAI {
  const config = PROVIDERS[provider];
  const apiKey = getProviderKey(provider);
  if (!apiKey) {
    throw new Error(`LLM provider "${provider}" has no key — add one on the Keys page (or set ${config.apiKeyEnv}).`);
  }
  const existing = clients.get(provider);
  if (existing && existing.key === apiKey) return existing.client;

  const client = new OpenAI({ apiKey, baseURL: config.baseURL, defaultHeaders: config.defaultHeaders });
  clients.set(provider, { key: apiKey, client });
  return client;
}

// Client-safe catalogue of the AI providers whose keys the Keys page manages.
export const KEY_PROVIDERS = [
  { id: 'groq', label: 'Groq', getUrl: 'https://console.groq.com/keys', note: 'Nova and several employees run here first.' },
  { id: 'openrouter', label: 'OpenRouter', getUrl: 'https://openrouter.ai/settings/keys', note: 'Free models; main fallback for most employees.' },
  { id: 'nvidia', label: 'NVIDIA', getUrl: 'https://build.nvidia.com/settings/api-keys', note: 'GLM models for code-heavy work.' },
  { id: 'gemini', label: 'Google Gemini', getUrl: 'https://aistudio.google.com/apikey', note: 'Extra capacity in the routing pools.' },
  { id: 'huggingface', label: 'Hugging Face', getUrl: 'https://huggingface.co/settings/tokens', note: 'Extra capacity in the routing pools.' },
] as const;

export type KeyProviderId = (typeof KEY_PROVIDERS)[number]['id'];

export function isKeyProvider(value: unknown): value is KeyProviderId {
  return KEY_PROVIDERS.some((p) => p.id === value);
}

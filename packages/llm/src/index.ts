export * from "./types.js";
export { AnthropicProvider } from "./anthropic.js";
export { MockProvider } from "./mock.js";
export { DEFAULT_LLM_MODEL, DEFAULT_MAX_TOKENS, MAX_TOOL_ROUNDS } from "./constants.js";

import { AnthropicProvider } from "./anthropic.js";
import { DEFAULT_LLM_MODEL } from "./constants.js";
import { MockProvider } from "./mock.js";
import type { LLMProvider } from "./types.js";

export interface ProviderOverrides {
  /** A caller-supplied API key (bring your own key). Never logged or stored. */
  apiKey?: string;
}

type ProviderFactory = (env: NodeJS.ProcessEnv, overrides: ProviderOverrides) => LLMProvider;

const PROVIDERS: Record<string, ProviderFactory> = {
  anthropic: (env, { apiKey = env.ANTHROPIC_API_KEY }) => {
    if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
    return new AnthropicProvider({ apiKey, model: env.LLM_MODEL || DEFAULT_LLM_MODEL });
  },
  mock: () => new MockProvider(),
};

/** Build the configured provider (`LLM_PROVIDER`, default anthropic). Single place to add vendors. */
export function createProviderFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  overrides: ProviderOverrides = {},
): LLMProvider {
  const name = env.LLM_PROVIDER || "anthropic";
  const factory = PROVIDERS[name];
  if (!factory) throw new Error(`Unknown LLM_PROVIDER "${name}" (expected: ${Object.keys(PROVIDERS).join(", ")})`);
  return factory(env, overrides);
}

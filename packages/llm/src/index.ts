export * from "./types.js";
export { AnthropicProvider } from "./anthropic.js";
export { DEFAULT_LLM_MODEL, DEFAULT_MAX_TOKENS } from "./constants.js";

import { AnthropicProvider } from "./anthropic.js";
import { DEFAULT_LLM_MODEL } from "./constants.js";
import type { LLMProvider } from "./types.js";

/** Build the configured provider from env. Single place to add OpenAI later. */
export function createProviderFromEnv(env: NodeJS.ProcessEnv = process.env): LLMProvider {
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  return new AnthropicProvider({ apiKey, model: env.LLM_MODEL || DEFAULT_LLM_MODEL });
}

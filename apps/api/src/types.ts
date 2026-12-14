import type { LLMProvider } from "@stackverdict/llm";

/** Everything createApp needs; built in index.ts. */
export interface AppDeps {
  llm: LLMProvider;
  webOrigin: string;
}

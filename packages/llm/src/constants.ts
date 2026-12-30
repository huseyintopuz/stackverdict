/** Used when LLM_MODEL is unset. The only place a model id is written. */
export const DEFAULT_LLM_MODEL = "claude-sonnet-5-5";

/** Used when a caller does not pass maxTokens. */
export const DEFAULT_MAX_TOKENS = 4096;

/** Follow-up requests allowed after the first; tools are switched off on the last one. */
export const MAX_TOOL_ROUNDS = 4;

/** A tool that takes longer is reported to the model as failed. */
export const TOOL_TIMEOUT_MS = 10_000;

/** A whole answer, all rounds and tools included, that takes longer is stopped with an error. */
export const ANSWER_TIMEOUT_MS = 120_000;

/** Longest quote or excerpt sent with a cited passage. */
export const MAX_QUOTE_CHARS = 300;

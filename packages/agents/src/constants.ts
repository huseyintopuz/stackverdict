import type { AdrStep } from "./types.js";

/** Per request. Includes the model's thinking, so these are well above the length of the text. */
export const STEP_MAX_TOKENS: Record<AdrStep, number> = { plan: 4096, research: 8192, compare: 8192, write: 8192 };

/** Below Vercel's limit of 300 seconds, so the browser gets an error event instead of a broken stream. */
export const WORKFLOW_TIMEOUT_MS = 240_000;

export const MAX_OPTIONS = 4;
export const MAX_CRITERIA = 6;
export const MAX_RESEARCH_ITEMS = 6;
export const MAX_CONSTRAINTS = 12;
export const MAX_TITLE_CHARS = 120;
/** Page titles can be whole posts. */
export const MAX_SOURCE_TITLE_CHARS = 120;

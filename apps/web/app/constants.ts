export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8787";

export const INTRO_TEXT =
  "Ask a technical decision. Answers check npm, GitHub and the web when facts may have changed, and link their sources.";
export const INPUT_PLACEHOLDER = "e.g. SignalR or Socket.io for a Next.js + ASP.NET chat?";
export const PENDING_TEXT = "…";
export const SOURCES_LABEL = "Sources";
export const PASSAGES_LABEL = "From your documents";
export const TOOL_ACTIVITY_TEXT = "Looking up current data…";
/** Keys are the tool names the API sends; unknown tools use TOOL_ACTIVITY_TEXT. */
export const TOOL_ACTIVITY_BY_NAME: Record<string, string> = {
  npm_package: "Checking npm…",
  github_repo: "Checking GitHub…",
  web_search: "Searching the web…",
  search_documents: "Reading your documents…",
};
/** `stopReason` value meaning the model ran out of output tokens. */
export const TRUNCATED_STOP_REASON = "max_tokens";
export const TRUNCATED_TEXT = "This answer was cut off at the length limit. Ask StackVerdict to continue to get the rest.";

export const USER_KEY_HEADER = "X-User-Api-Key";
export const REMAINING_HEADER = "X-Free-Answers-Remaining";
export const API_KEY_STORAGE_KEY = "stackverdict.userApiKey";
export const API_KEY_PLACEHOLDER = "sk-ant-…";
export const API_KEY_HELP =
  "Your key is kept in this browser tab only (sessionStorage) and sent to the StackVerdict API with each question. It is never stored or logged on the server.";
export const DAILY_LIMIT_TEXT =
  "Today's free demo answers are used up. Add your own Anthropic API key to keep going, or come back tomorrow.";
export const VISITOR_LIMIT_TEXT = "You've used your free answers. Add your own Anthropic API key to keep going, or come back in";
